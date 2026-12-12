import asyncio
import json
import os
import re
import time
from pathlib import Path
from typing import Any, AsyncIterator, Literal

import aiohttp
import edge_tts
from dotenv import load_dotenv
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")
load_dotenv(Path(__file__).resolve().parent / ".env")

INDIAN_STATES: list[dict[str, Any]] = json.loads(
    (ROOT_DIR / "src" / "data" / "indianStates.json").read_text(encoding="utf-8")
)
MH_DISTRICTS: list[dict[str, Any]] = json.loads(
    (ROOT_DIR / "src" / "data" / "maharashtraDistricts.json").read_text(encoding="utf-8")
)

app = FastAPI(title="El Nino Guard AI Backend", version="1.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

VALID_SECTIONS = {
    "summary",
    "enso",
    "map",
    "ranking",
    "planner",
    "simulator",
    "advisory",
    "expert-room",
}

VALID_PAGES = {
    "overview",
    "enso",
    "rainfall-temp",
    "india-map",
    "maharashtra",
    "planner",
    "simulator",
    "ranking",
    "pipeline",
    "validation",
    "advisory",
    "expert-room",
    "summary",
    "whatsapp",
    "sources",
}

VALID_LAYERS = {
    "rainfall",
    "soilMoisture",
    "groundwater",
    "reservoir",
    "heat",
    "combinedRisk",
}

VALID_SCOPES = {"india", "maharashtra"}


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)
    language: Literal["en", "hi", "mr"] = "en"
    location: dict[str, Any] = Field(default_factory=dict)
    dashboardData: dict[str, Any] = Field(default_factory=dict)
    fullDetail: bool | None = None


class AskResponse(BaseModel):
    reply: str
    targetSection: str
    targetPage: str
    targetLayer: str | None = None
    targetScope: str | None = None
    confidenceNote: str
    usedFallback: bool
    provider: str
    isFullDetail: bool = False
    isSmallTalk: bool = False
    smallTalkIntent: str | None = None
    detectedStateId: str | None = None
    detectedDistrictId: str | None = None
    hasDistrictData: bool = True


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=1200)
    language: Literal["en", "hi", "mr"] = "en"
    voice: str | None = None
    rate: str = "+12%"


EDGE_TTS_VOICES: dict[str, dict[str, str]] = {
    "en": {
        "primary": "en-IN-PrabhatNeural",
        "alternate": "en-IN-NeerjaExpressiveNeural",
    },
    "hi": {
        "primary": "hi-IN-MadhurNeural",
        "alternate": "hi-IN-SwaraNeural",
    },
    "mr": {
        "primary": "mr-IN-ManoharNeural",
        "alternate": "mr-IN-AarohiNeural",
    },
}

DEFAULT_TTS_RATE = "+12%"

DISTRICT_ALIASES: dict[str, str] = {
    "नागपुर": "NAGPUR",
    "नागपूर": "NAGPUR",
    "पुणे": "PUNE",
    "नाशिक": "NASHIK",
    "अकोला": "AKOLA",
    "अमरावती": "AMRAVATI",
    "वर्धा": "WARDHA",
    "यवतमाळ": "YAVATMAL",
    "यवतमाल": "YAVATMAL",
    "चंद्रपूर": "CHANDRAPUR",
    "चंद्रपुर": "CHANDRAPUR",
    "भंडारा": "BHANDARA",
    "गोंदिया": "GONDIA",
    "गडचिरोली": "GADCHIROLI",
    "बुलढाणा": "BULDHANA",
    "वाशिम": "WASHIM",
    "सातारा": "SATARA",
    "सांगली": "SANGLI",
    "कोल्हापूर": "KOLHAPUR",
    "सोलापूर": "SOLAPUR",
    "सोलापुर": "SOLAPUR",
    "लातूर": "LATUR",
    "बीड": "BEED",
    "जालना": "JALNA",
    "नांदेड": "NANDED",
    "परभणी": "PARBHANI",
    "हिंगोली": "HINGOLI",
    "ठाणे": "THANE",
    "पालघर": "PALGHAR",
    "रायगड": "RAIGAD",
    "रत्नागिरी": "RATNAGIRI",
    "सिंधुदुर्ग": "SINDHUDURG",
    "धुळे": "DHULE",
    "जळगाव": "JALGAON",
    "नंदुरबार": "NANDURBAR",
    "ahmednagar": "AHILYANAGAR",
    "ahilyanagar": "AHILYANAGAR",
    "aurangabad": "CHHATRAPATI_SAMBHAJINAGAR",
    "sambhajinagar": "CHHATRAPATI_SAMBHAJINAGAR",
    "osmanabad": "DHARASHIV",
    "dharashiv": "DHARASHIV",
    "mumbai": "MUMBAI_SUBURBAN",
    "मुंबई": "MUMBAI_SUBURBAN",
}

STATE_ALIASES: dict[str, str] = {
    "महाराष्ट्र": "MH",
    "कर्नाटक": "KA",
    "तेलंगाना": "TS",
    "राजस्थान": "RJ",
    "गुजरात": "GJ",
    "बिहार": "BR",
    "पंजाब": "PB",
    "हरियाणा": "HR",
    "केरल": "KL",
    "तमिलनाडु": "TN",
    "ओडिशा": "OD",
    "असम": "AS",
    "मध्य प्रदेश": "MP",
    "उत्तर प्रदेश": "UP",
    "आंध्र प्रदेश": "AP",
    "पश्चिम बंगाल": "WB",
    "delhi": "DL",
    "दिल्ली": "DL",
    "kashmir": "JK",
}


def sanitize_spoken_reply(text: str) -> str:
    cleaned = re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]", "", text)
    cleaned = re.sub(r"[*_`~#>•|]", " ", cleaned)
    cleaned = re.sub(r"(?m)^\s*[-–—]\s+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


NAGPUR_FALLBACKS: dict[str, dict[str, str]] = {
    "en": {
        "map": "I have opened the Drought Map for {place}. It shows {rainProb}, soil moisture around {soil}%, and reservoir storage near {reservoir}%.",
        "maharashtra": "I have opened the Maharashtra and Nagpur forecast. Nagpur shows {rainProb}, with Totladoh reservoir storage at {reservoir}%.",
        "ranking": "Here is the India Rainfall and State Ranking view. Versus each state's own normal, Rajasthan, Maharashtra, and Karnataka face around 70 to 74% chance of below-normal rain, medium confidence.",
        "planner": "Here is the Lead-Time Planner for {place}. May and June carry high heat risk; wait for 75mm cumulative rain before sowing, open conservation furrows in July, and reserve one September irrigation for pod filling.",
        "simulator": "I have opened the Crop Switch Simulator. Moving rainfed Cotton to short-duration Soybean JS-9305 plus Pigeon Pea saves about 34% water and raises harvest survival from about 54% to 82%, medium confidence.",
        "advisory": "Here are the official IMD, ICAR, and KVK Nagpur advisories: wait for 75mm rain before sowing, use Broad-Bed Furrow planting, and mulch Santra orchards.",
        "enso": "Here is the Pacific El Niño 1950 to 2026 chart. NOAA Niño 3.4 is at +1.18°C, giving about a 72% chance of El Niño persisting through monsoon onset, medium confidence.",
        "expert-room": "Here is the scientist-only Expert Discussion Room with the human-approved consensus: about 70% chance of below-normal rain for Nagpur, medium confidence.",
        "summary": "Here is the combined {place} Farmer Summary: {rainProb}. Wait for 75mm rain before sowing, plant Soybean JS-9305 plus Pigeon Pea on BBF beds, mulch orchards, and choose Chickpea for Rabi.",
    },
    "hi": {
        "map": "मैंने {place} के लिए सूखा मानचित्र खोल दिया है। यहाँ {rainProb}, मिट्टी की नमी लगभग {soil}% और बांध भंडारण {reservoir}% दिख रहा है।",
        "maharashtra": "मैंने महाराष्ट्र और नागपुर का पूर्वानुमान खोल दिया है। नागपुर में {rainProb} और तोतलाडोह बांध भंडारण {reservoir}% है।",
        "ranking": "यहाँ भारत वर्षा और राज्य रैंकिंग चार्ट है। अपने सामान्य स्तर की तुलना में राजस्थान, महाराष्ट्र और कर्नाटक में कम बारिश की लगभग 70 से 74% संभावना है, मध्यम विश्वास के साथ।",
        "planner": "मैंने {place} की माह-वार योजना खोल दी है। जून में 75 मिमी बारिश के बाद ही बुवाई करें, जुलाई में संरक्षण नाली बनाएं और सितंबर में फली भरते समय एक सिंचाई बचाकर रखें।",
        "simulator": "मैंने फसल बदलाव सिम्युलेटर खोल दिया है। कपास की जगह सोयाबीन और तूर लगाने से लगभग 34% पानी बचता है और फसल बचने की संभावना 54% से बढ़कर लगभग 82%, मध्यम विश्वास हो जाती है।",
        "advisory": "यहाँ IMD, ICAR और KVK नागपुर की सरकारी सलाह है। 75 मिमी बारिश से पहले सूखी बुवाई न करें, BBF मेड़ नाली अपनाएं और संतरा बागों में मल्चिंग करें।",
        "enso": "यहाँ 1950 से 2026 का NOAA निनो 3.4 ग्राफ है। सूचकांक +1.18°C पर है और मानसून तक अल नीनो बने रहने की लगभग 72% संभावना है, मध्यम विश्वास।",
        "expert-room": "यहाँ वैज्ञानिक चर्चा कक्ष का मानव-स्वीकृत सारांश है: नागपुर में कम बारिश की लगभग 70% संभावना, मध्यम विश्वास।",
        "summary": "यहाँ {place} का संयुक्त किसान सारांश है। {rainProb}। 75 मिमी बारिश के बाद ही बुवाई करें, सोयाबीन और तूर की अंतरफसल लगाएं और रबी में चना चुनें।",
    },
    "mr": {
        "map": "मी {place} साठी दुष्काळ नकाशा उघडला आहे। येथे {rainProb}, जमिनीतील ओलावा सुमारे {soil}% आणि धरण पाणीसाठा {reservoir}% दिसत आहे.",
        "maharashtra": "मी महाराष्ट्र आणि नागपूरचा अंदाज उघडला आहे. नागपूरमध्ये {rainProb} असून तोतलाडोह धरणसाठा {reservoir}% आहे.",
        "ranking": "येथे भारत पाऊस आणि राज्य क्रमवारी तक्ता आहे. नेहमीच्या सरासरीच्या तुलनेत राजस्थान, महाराष्ट्र आणि कर्नाटकमध्ये कमी पावसाची सुमारे 70 ते 74% शक्यता आहे, मध्यम विश्वास.",
        "planner": "मी {place} चे महिनावार नियोजन उघडले आहे. 75 मिमी पाऊस झाल्यावरच पेरणी करा, जुलैच्या खंडासाठी सरी-वरंबा करा आणि सप्टेंबरमध्ये शेंगा भरताना एक संरक्षित पाणी द्या.",
        "simulator": "मी पीक बदल सिम्युलेटर उघडला आहे. कापसाऐवजी सोयाबीन आणि तूर घेतल्यास सुमारे 34% पाणी वाचते आणि पीक टिकण्याची शक्यता 54% वरून सुमारे 82%, मध्यम विश्वास वाढते.",
        "advisory": "येथे IMD, ICAR आणि KVK नागपूरचा सरकारी सल्ला आहे. 75 मिमी पावसापूर्वी कोरडी पेरणी टाळा, BBF सरी-वरंबा वापरा आणि संत्रा बागेत मल्चिंग करा.",
        "enso": "येथे 1950 ते 2026 चा NOAA निनो 3.4 आलेख आहे. निर्देशांक +1.18°C वर असून मान्सूनपर्यंत एल निनो राहण्याची सुमारे 72% शक्यता आहे, मध्यम विश्वास.",
        "expert-room": "येथे शास्त्रज्ञ चर्चा कक्षाचा मंजूर सारांश आहे. नागपूरमध्ये कमी पावसाची सुमारे 70% शक्यता, मध्यम विश्वास.",
        "summary": "येथे {place} साठी एकत्रित शेतकरी सारांश आहे. {rainProb}. 75 मिमी पावसाची वाट पहा, सोयाबीन आणि तूर आंतरपीक घ्या आणि रब्बीत हरभरा पेरा.",
    },
}


def detect_message_language(text: str, requested: str) -> str:
    if re.search(r"[\u0900-\u097F]", text):
        if re.search(r"(ळ|आहे|आहेत|नाही|कसे|कधी|करावे|पाऊस|पावसा|शेतकरी|नागपूर|पीक|पिके|शेती|सांगा|कोणते|धरण|पेरणी|काय|होईल|सविस्तर|माहिती|आहात|आभारी|पुन्हा भेटू|निरोप|शुभ सकाळ|कसा आहेस|नियोजन|उघडा|दाखवा|नकाशा|थर|सल्ला|क्रमवारी|दुष्काळ)", text):
            return "mr"
        if re.search(r"(कैसे|हैं|हूँ|क्या|नमस्ते|शुक्रिया|धन्यवाद|अलविदा)", text):
            return "hi"
        if "नमस्कार" in text:
            return "mr"
        return "hi"
    if re.search(r"\b(aahe|ahe|kasa|kase|kadhi|paus|sheti|shetkari|pik|karave|sanga|kuthla|nagpurche|perni|dharan|kay|hoil|mahiti|namaskar|aabhari|punha bhetu)\b", text, re.I):
        return "mr"
    if re.search(r"\b(kya|kaise|kab|barish|baarish|fasal|kheti|kisan|batao|bataiye|chahiye|paani|kapas|gehu|chana|mausam|nahi|hai|mein|kaun|kitna|sukha|samjhao|asar|bata|namaste|dhanyawad|dhanyavaad|shukriya|alvida)\b", text, re.I):
        return "hi"
    if re.search(r"\b(hello|hi|hey|good morning|good afternoon|good evening|thanks|thank you|bye|goodbye|how are you|what|when|where|how|which|should|show|explain|rain|rainfall|crop|drought|map|weather|forecast|tell|everything|detail)\b", text, re.I):
        return "en"
    return requested if requested in {"en", "hi", "mr"} else "en"


SMALL_TALK_REPLIES: dict[str, dict[str, str]] = {
    "greeting": {
        "en": "Hello! How can I help you today?",
        "hi": "नमस्ते! आज मैं आपकी क्या मदद कर सकता हूँ?",
        "mr": "नमस्कार! मी तुम्हाला कशी मदत करू शकतो?",
    },
    "how_are_you": {
        "en": "I am doing well and ready to help! What would you like to know today?",
        "hi": "मैं बिल्कुल ठीक हूँ और मदद के लिए तैयार हूँ! आज आप क्या जानना चाहते हैं?",
        "mr": "मी अगदी ठीक आहे आणि मदतीसाठी तयार आहे! आज तुम्हाला काय जाणून घ्यायचे आहे?",
    },
    "thanks": {
        "en": "You are welcome! Ask me anytime if you need rainfall or crop advice.",
        "hi": "आपका स्वागत है! बारिश या फसल से जुड़ा कोई भी सवाल कभी भी पूछें।",
        "mr": "तुमचे स्वागत आहे! पाऊस किंवा पिकाबद्दल कधीही विचारा.",
    },
    "bye": {
        "en": "Goodbye! Wishing you a safe and healthy harvest.",
        "hi": "नमस्ते, फिर मिलेंगे! आपकी अच्छी फसल की शुभकामनाएँ।",
        "mr": "पुन्हा भेटूया! तुमच्या चांगल्या पिकासाठी शुभेच्छा.",
    },
}


def detect_small_talk_intent(question: str, lang: str) -> dict[str, Any] | None:
    cleaned = re.sub(r"[!?.।,;:]+", " ", question.lower())
    cleaned = re.sub(r"\b(jarvis|sir|ji|mitra|भाई|जी|सर|जार्विस)\b", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if not cleaned:
        return None

    intent: str | None = None
    if re.match(
        r"^(hello|hi|hey|hii|helo|good morning|good afternoon|good evening|namaste|namaskar|namaskaram|suprabhat|shubh sakal|नमस्ते|नमस्कार|हाय|हेलो|हैलो|हॅलो|सुप्रभात|शुभ प्रभात|शुभ सकाळ)$",
        cleaned,
    ):
        intent = "greeting"
    elif re.match(
        r"^(how are you|how r u|how are you doing|kaise ho|kaise hain|aap kaise ho|aap kaise hain|kasa ahes|kase ahat|tumhi kase ahat|कैसे हो|आप कैसे हैं|आप कैसे हो|तुम्ही कसे आहात|कसे आहात|कसा आहेस)$",
        cleaned,
    ):
        intent = "how_are_you"
    elif re.match(
        r"^(thanks|thank you|thank u|thx|ty|dhanyawad|dhanyavaad|shukriya|aabhar|aabhari ahe|धन्यवाद|शुक्रिया|आभार|आभारी आहे|खूप आभारी आहे)$",
        cleaned,
    ):
        intent = "thanks"
    elif re.match(
        r"^(bye|goodbye|bye bye|good night|see you|alvida|fir milenge|punha bhetu|निरोप|अलविदा|बाय|फिर मिलेंगे|पुन्हा भेटू|पुन्हा भेटूया)$",
        cleaned,
    ):
        intent = "bye"

    if not intent:
        return None

    return {
        "intent": intent,
        "reply": SMALL_TALK_REPLIES[intent].get(lang, SMALL_TALK_REPLIES[intent]["en"]),
    }


def detect_local_navigation_intent(question: str, lang: str) -> dict[str, Any] | None:
    q = re.sub(r"[!?.,।]+", " ", question.lower())
    q = re.sub(r"\s+", " ", q).strip()
    if not q or is_full_detail_request(q, None):
        return None
    if re.search(
        r"\b(what|why|how|when|which|compare|explain|effect|chance|probability|predict|forecast|should i|kya|kaise|kyon|kitna|batao|काय|का|कसे|किती)\b",
        q,
        re.I,
    ):
        return None
    is_cmd = bool(
        re.search(
            r"\b(open|show|view|go to|switch to|display|khole|kholo|dikhao|dikhaiye|खोलो|खोलें|दिखाओ|दिखाइए|उघडा|दाखवा)\b",
            q,
            re.I,
        )
    )
    words = q.split()
    if not is_cmd and len(words) > 4:
        return None

    is_mh = bool(re.search(r"(\bmaharashtra\b|\bnagpur\b|महाराष्ट्र|नागपुर|नागपूर)", q, re.I))
    layer = None
    if re.search(r"groundwater|borewell|भूजल", q, re.I):
        layer = "groundwater"
    elif re.search(r"soil|moisture|मिट्टी|ओलावा", q, re.I):
        layer = "soilMoisture"
    elif re.search(r"reservoir|dam|बांध|धरण", q, re.I):
        layer = "reservoir"
    elif re.search(r"heat|temp|गर्मी|उष्ण", q, re.I):
        layer = "heat"
    elif re.search(r"rain|बारिश|पाऊस", q, re.I):
        layer = "rainfall"
    elif re.search(r"combined|drought|सूखा|दुष्काळ", q, re.I) and re.search(r"layer|परत|थर", q, re.I):
        layer = "combinedRisk"

    layer_names = {
        "rainfall": {"en": "rainfall", "hi": "बारिश", "mr": "पाऊस"},
        "soilMoisture": {"en": "soil moisture", "hi": "मिट्टी नमी", "mr": "जमिनीचा ओलावा"},
        "groundwater": {"en": "groundwater", "hi": "भूजल", "mr": "भूजल"},
        "reservoir": {"en": "reservoir", "hi": "बांध", "mr": "धरण साठा"},
        "heat": {"en": "heat", "hi": "गर्मी", "mr": "उष्णता"},
        "combinedRisk": {"en": "combined risk", "hi": "संयुक्त जोखिम", "mr": "एकत्रित धोका"},
    }
    if layer and (re.search(r"layer|map|परत|थर|नक्शा|नकाशा|show|dikhao|दाखवा|दिखाओ", q, re.I) or len(words) <= 3):
        pg = "maharashtra" if is_mh else "india-map"
        lbl = layer_names[layer].get(lang, layer_names[layer]["en"])
        reply = f"{lbl} परत दिखा रहा हूँ।" if lang == "hi" else (f"{lbl} थर दाखवत आहे." if lang == "mr" else f"Showing {lbl} layer now.")
        return {"intent": "show_layer", "page": pg, "section": "map", "layer": layer, "scope": "maharashtra" if is_mh else "india", "reply": reply}

    page_defs = [
        (r"drought map|india map|सूखा नक्शा|भारत नक्शा|दुष्काळ नकाशा|नक्शा|नकाशा", ("maharashtra" if is_mh else "india-map", "map", "maharashtra" if is_mh else "india", {"en": "Drought Map", "hi": "सूखा नक्शा", "mr": "दुष्काळ नकाशा"})),
        (r"maharashtra|nagpur|महाराष्ट्र|नागपुर|नागपूर", ("maharashtra", "map", "maharashtra", {"en": "Maharashtra view", "hi": "महाराष्ट्र नक्शा", "mr": "महाराष्ट्र नकाशा"})),
        (r"planner|योजना|नियोजन", ("planner", "planner", None, {"en": "Lead-Time Planner", "hi": "माह-वार योजना", "mr": "महिनावार नियोजन"})),
        (r"simulator|crop switch|फसल|पीक", ("simulator", "simulator", None, {"en": "Crop Switch Simulator", "hi": "फसल बदलाव सिम्युलेटर", "mr": "पीक बदल सिम्युलेटर"})),
        (r"ranking|रैंकिंग|क्रमवारी", ("ranking", "ranking", None, {"en": "State Ranking", "hi": "राज्य रैंकिंग", "mr": "राज्य क्रमवारी"})),
        (r"advisory|imd|icar|kvk|सलाह|सल्ला", ("advisory", "advisory", None, {"en": "Government Advisory", "hi": "सरकारी सलाह", "mr": "सरकारी सल्ला"})),
        (r"expert|scientist|वैज्ञानिक|शास्त्रज्ञ", ("expert-room", "expert-room", None, {"en": "Expert Room", "hi": "वैज्ञानिक कक्ष", "mr": "शास्त्रज्ञ कक्ष"})),
        (r"summary|सारांश", ("summary", "summary", None, {"en": "Farmer Summary", "hi": "किसान सारांश", "mr": "शेतकरी सारांश"})),
        (r"enso|pacific|el nino|प्रशांत|अल नीनो|एल निनो", ("enso", "enso", None, {"en": "Pacific El Niño chart", "hi": "प्रशांत अल नीनो ग्राफ", "mr": "प्रशांत एल निनो आलेख"})),
    ]
    for pat, (pg, sec, scp, labels) in page_defs:
        if re.search(pat, q, re.I):
            if not is_cmd and len(words) > 3:
                return None
            lbl = labels.get(lang, labels["en"])
            reply = f"{lbl} खोल रहा हूँ।" if lang == "hi" else (f"{lbl} उघडत आहे." if lang == "mr" else f"Opening {lbl} now.")
            return {"intent": "open_page", "page": pg, "section": sec, "layer": "combinedRisk" if sec == "map" else None, "scope": scp, "reply": reply}
    return None


def is_full_detail_request(question: str, explicit_flag: bool | None) -> bool:
    if explicit_flag is not None:
        return explicit_flag
    q = question.lower()
    return bool(
        re.search(
            r"(tell me everything|full detail|full details|complete briefing|what is the effect|what are the effects|everything about|all details|explain everything|explain fully|in detail|el nino|el niño|pacific|nino 3\.4|my region|i am from|i'm from|सब कुछ|पूरी जानकारी|पूरा विवरण|क्या असर|विस्तार से|पूरा समझाओ|अल नीनो|एल निनो|प्रशांत|मेरा क्षेत्र|सविस्तर|संपूर्ण माहिती|काय परिणाम|पूर्ण माहिती|माझा भाग)",
            q,
        )
    )


def detect_location_in_question(question: str, fallback_loc: dict[str, Any]) -> dict[str, Any]:
    q_lower = question.lower()
    matched_district: dict[str, Any] | None = None
    for d in MH_DISTRICTS:
        clean_name = d["name"].split("(")[0].strip().lower()
        if clean_name and clean_name in q_lower:
            matched_district = d
            break
    if not matched_district:
        for alias, did in DISTRICT_ALIASES.items():
            if alias in q_lower:
                matched_district = next((d for d in MH_DISTRICTS if d["id"] == did), None)
                if matched_district:
                    break

    matched_state: dict[str, Any] | None = (
        next((s for s in INDIAN_STATES if s["id"] == "MH"), None) if matched_district else None
    )
    if not matched_state:
        for s in INDIAN_STATES:
            clean_name = s["name"].split("(")[0].strip().lower()
            if clean_name and clean_name in q_lower:
                matched_state = s
                break
    if not matched_state:
        for alias, sid in STATE_ALIASES.items():
            if alias in q_lower:
                matched_state = next((s for s in INDIAN_STATES if s["id"] == sid), None)
                if matched_state:
                    break

    requested_unknown_district: str | None = None
    has_district_data = bool(matched_district)
    if not matched_district:
        en_match = re.search(r"\b(?:from|in|about)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)", question)
        if en_match:
            candidate = en_match.group(1).strip()
            state_clean = matched_state["name"].split("(")[0].strip().lower() if matched_state else ""
            if candidate.lower() != state_clean and not re.match(
                r"^(india|el\s*nino|el\s*niño|pacific|pacific\s*ocean|monsoon|drought|crop|cotton|nagpur|detail|details|everything)$",
                candidate,
                re.I,
            ):
                requested_unknown_district = candidate
                has_district_data = False

    if not matched_state and not matched_district and not requested_unknown_district:
        # Use UI-selected location when user doesn't mention another place
        fallback_state_name = fallback_loc.get("state") or "Maharashtra"
        fallback_dist_name = fallback_loc.get("district")
        matched_state = next(
            (s for s in INDIAN_STATES if s["name"].lower() == str(fallback_state_name).lower()),
            INDIAN_STATES[0],
        )
        if fallback_dist_name:
            matched_district = next(
                (d for d in MH_DISTRICTS if d["name"].lower() == str(fallback_dist_name).lower()),
                None,
            )
            has_district_data = bool(matched_district)

    return {
        "state": matched_state,
        "district": matched_district,
        "requestedUnknownDistrict": requested_unknown_district,
        "hasDistrictData": has_district_data,
    }


def infer_navigation_targets(
    question: str, loc_info: dict[str, Any] | None = None
) -> tuple[str, str, str | None, str | None]:
    q = question.lower()
    layer = None
    scope = None
    if any(k in q for k in ["groundwater", "borewell", "भूजल"]):
        layer = "groundwater"
    elif any(k in q for k in ["soil", "moisture", "मिट्टी", "ओलावा"]):
        layer = "soilMoisture"
    elif any(k in q for k in ["reservoir", "dam", "totladoh", "बांध", "धरण"]):
        layer = "reservoir"
    elif any(k in q for k in ["heat", "temp", "गर्मी", "उष्ण"]):
        layer = "heat"
    elif any(k in q for k in ["drought", "सूखा", "दुष्काळ"]):
        layer = "combinedRisk"

    if (
        (loc_info and loc_info.get("district"))
        or (loc_info and loc_info.get("state") and loc_info["state"]["id"] == "MH")
        or any(k in q for k in ["nagpur", "maharashtra", "vidarbha", "नागपुर", "नागपूर", "महाराष्ट्र"])
    ):
        scope = "maharashtra"

    if any(k in q for k in ["drought", "map", "layer", "groundwater", "soil", "सूखा", "नक्श", "नकाश", "दुष्काळ"]):
        if scope == "maharashtra" and "india" not in q and "भारत" not in q:
            return "map", "maharashtra", layer or "combinedRisk", "maharashtra"
        return "map", "india-map", layer or "combinedRisk", "india"
    if any(k in q for k in ["rain", "outlook", "weather", "monsoon", "barish", "baarish", "paus", "बारिश", "पाऊस", "मौसम"]):
        if scope == "maharashtra":
            return "map", "maharashtra", "rainfall", "maharashtra"
        return "ranking", "rainfall-temp", "rainfall", "india"
    if any(k in q for k in ["rank", "state", "compare", "worst", "रैंकिंग", "राज्य", "क्रमवारी"]):
        return "ranking", "ranking", None, None
    if any(k in q for k in ["plan", "month", "sow", "irrigat", "july", "june", "योजना", "बुवाई", "सिंचाई", "पेरणी"]):
        return "planner", "planner", None, None
    if any(k in q for k in ["crop", "switch", "simulat", "cotton", "soybean", "tur", "pigeon pea", "फसल", "कपास", "सोयाबीन", "पीक", "तूर"]):
        return "simulator", "simulator", None, None
    if any(k in q for k in ["imd", "icar", "kvk", "advis", "govt", "government", "सलाह", "सल्ला", "सरकार"]):
        return "advisory", "advisory", None, None
    if any(k in q for k in ["enso", "nino", "niño", "la nina", "noaa", "अल नीनो", "एल निनो"]):
        return "enso", "enso", None, None
    if any(k in q for k in ["scientist", "expert", "approved", "room", "वैज्ञानिक", "शास्त्रज्ञ"]):
        return "expert-room", "expert-room", None, None
    return "summary", "summary", None, scope


def section_to_default_page(section: str) -> str:
    mapping = {
        "enso": "enso",
        "map": "india-map",
        "ranking": "rainfall-temp",
        "planner": "planner",
        "simulator": "simulator",
        "advisory": "advisory",
        "expert-room": "expert-room",
        "summary": "summary",
    }
    return mapping.get(section, "summary")


FULL_DETAIL_STEP_MAP: dict[str, tuple[str, str, str | None]] = {
    "PACIFIC": ("enso", "enso", None),
    "ANALYSIS": ("ranking", "ranking", None),
    "REGION": ("map", "maharashtra", "rainfall"),
    "PLANNER": ("planner", "planner", "soilMoisture"),
    "TODO": ("simulator", "simulator", None),
    "DONT": ("advisory", "advisory", None),
}


def build_full_detail_steps_fallback(
    lang: str, loc_info: dict[str, Any]
) -> list[dict[str, Any]]:
    dist = loc_info.get("district")
    state = loc_info.get("state") or INDIAN_STATES[0]
    unknown_dist = loc_info.get("requestedUnknownDistrict")
    has_mh = state["id"] == "MH" and bool(dist)
    outlook_page = "maharashtra" if has_mh else "india-map"
    outlook_scope = "maharashtra" if has_mh else "india"

    region = dist or state
    place = f"{dist['name']}, {state['name']}" if dist else (
        f"{unknown_dist}, {state['name']}" if unknown_dist else state["name"]
    )
    rain_pct = region.get("rainfallDeparturePct", -16)
    rain_prob = region.get("rainfallProbText", "about 70% chance of below-normal rain, medium confidence")
    soil = region.get("soilMoisturePct", 32)
    gw = region.get("groundwaterStressIdx", 68)
    reservoir = region.get("reservoirStoragePct", 44)
    temp = region.get("tempAnomalyC", 1.6)

    if lang == "hi":
        no_data_note = (
            f"{unknown_dist} जिले का स्थानीय डेटा उपलब्ध नहीं है, इसलिए {state['name']} राज्य स्तर का अनुमान दिखा रहे हैं।"
            if unknown_dist
            else ""
        )
        steps = [
            ("PACIFIC", "enso", "enso", None, "प्रशांत महासागर में अल नीनो सक्रिय है।"),
            ("PACIFIC", "enso", "enso", None, "निनो तीन दशमलव चार सूचकांक प्लस एक दशमलव एक आठ डिग्री पर है, जो मध्यम से मजबूत स्थिति दिखाता है।"),
            ("PACIFIC", "enso", "enso", None, "गर्म समुद्री सतह मानसूनी हवाओं को कमजोर करती है, इसलिए मानसून तक अल नीनो की लगभग 72 प्रतिशत संभावना, मध्यम विश्वास है।"),
            ("ANALYSIS", "ranking", "ranking", None, "पिछले अल नीनो वर्षों में भारत के कई हिस्सों में सामान्य से कम बारिश और अधिक गर्मी दर्ज हुई।"),
            ("ANALYSIS", "ranking", "ranking", None, "राज्य रैंकिंग में महाराष्ट्र माइनस 18 प्रतिशत, कर्नाटक माइनस 16 प्रतिशत और तेलंगाना माइनस 15 प्रतिशत के साथ सबसे अधिक प्रभावित हैं, जबकि केरल और असम अपेक्षाकृत सुरक्षित हैं।"),
            ("ANALYSIS", "ranking", "ranking", None, "हमारे मशीन लर्निंग मॉडल के अनुसार कम बारिश की लगभग 70 प्रतिशत संभावना, मध्यम विश्वास है।"),
            ("REGION", "map", outlook_page, "rainfall", f"{place} में बारिश सामान्य से {rain_pct} प्रतिशत पर है, जिससे खरीफ नमी पर सीधा दबाव है।"),
            ("REGION", "map", outlook_page, "rainfall", f"तापमान सामान्य से प्लस {temp} डिग्री ऊपर है और मिट्टी की नमी केवल {soil} प्रतिशत रह गई है।"),
            ("REGION", "map", outlook_page, "rainfall", f"भूजल तनाव सूचकांक {gw} पर है और बांध भंडारण {reservoir} प्रतिशत होने से सिंचाई की गुंजाइश सीमित है।"),
        ]
        if no_data_note:
            steps.append(("REGION", "map", outlook_page, "rainfall", no_data_note))
        steps.extend([
            ("PLANNER", "planner", "planner", "soilMoisture", "मई और जून की शुरुआत में अधिक गर्मी के कारण बुवाई में देरी का जोखिम रहता है।"),
            ("PLANNER", "planner", "planner", "soilMoisture", "जुलाई में मानसून के बीच लंबा सूखा अंतराल आने से पौधों को नमी का तनाव हो सकता है।"),
            ("PLANNER", "planner", "planner", "soilMoisture", "अगस्त और सितंबर में फली भरते समय संरक्षित पानी की एक सिंचाई उपज बचाने के लिए जरूरी होगी।"),
            ("TODO", "simulator", "simulator", None, "कपास के कुछ रकबे को सोयाबीन जे एस 9305 और तूर में बदलें क्योंकि इससे 34 प्रतिशत पानी बचता है और सफलता 82 प्रतिशत तक रहती है, मध्यम विश्वास।"),
            ("TODO", "simulator", "simulator", None, "कम से कम 75 मिलीमीटर बारिश जमा होने के बाद ही बुवाई करें ताकि बीज सुरक्षित अंकुरित हों।"),
            ("TODO", "simulator", "simulator", None, "बी बी एफ मेड़ नाली अपनाएं और आई एम डी, आई सी ए आर तथा के वी के की सिंचाई सलाह का पालन करें।"),
            ("DONT", "advisory", "advisory", None, "75 मिलीमीटर बारिश से पहले सूखी बुवाई बिल्कुल न करें क्योंकि नमी कम होने पर अंकुरण खराब हो सकता है।"),
            ("DONT", "advisory", "advisory", None, "अधिक पानी वाली लंबी अवधि की फसलें न लगाएं क्योंकि सूखे अंतराल में नुकसान बढ़ जाता है।"),
            ("DONT", "advisory", "advisory", None, "बांध और भूजल पानी को जुलाई से पहले खर्च न करें और कभी भी केवल एक अनुमान पर भरोसा न करें।"),
        ])
        return [
            {
                "tag": t,
                "targetSection": sec,
                "targetPage": pg,
                "targetLayer": lyr,
                "targetScope": outlook_scope,
                "text": txt,
            }
            for t, sec, pg, lyr, txt in steps
        ]

    if lang == "mr":
        no_data_note = (
            f"{unknown_dist} जिल्ह्याचा स्थानिक डेटा सध्या उपलब्ध नाही, म्हणून {state['name']} राज्यस्तरीय अंदाज दाखवत आहोत."
            if unknown_dist
            else ""
        )
        steps = [
            ("PACIFIC", "enso", "enso", None, "प्रशांत महासागरात एल निनो सक्रिय आहे."),
            ("PACIFIC", "enso", "enso", None, "निनो तीन पूर्णांक चार निर्देशांक अधिक एक पूर्णांक एक आठ अंशावर मध्यम ते तीव्र स्थिती दाखवतो."),
            ("PACIFIC", "enso", "enso", None, "समुद्राचे उबदार पाणी मान्सूनचे वारे कमकुवत करते, त्यामुळे मान्सूनपर्यंत एल निनो राहण्याची 72 टक्के शक्यता, मध्यम विश्वास आहे."),
            ("ANALYSIS", "ranking", "ranking", None, "मागील एल निनो वर्षांमध्ये भारताच्या हवामानात कमी पाऊस आणि जास्त उष्णता दिसून आली आहे."),
            ("ANALYSIS", "ranking", "ranking", None, "राज्य क्रमवारीत महाराष्ट्र उणे 18 टक्के, कर्नाटक उणे 16 टक्के आणि तेलंगणा सर्वाधिक बाधित आहेत, तर केरळ आणि आसाम सुरक्षित आहेत."),
            ("ANALYSIS", "ranking", "ranking", None, "आमच्या मशीन लर्निंग मॉडेलनुसार सरासरीपेक्षा कमी पावसाची सुमारे 70 टक्के शक्यता, मध्यम विश्वास आहे."),
            ("REGION", "map", outlook_page, "rainfall", f"{place} मध्ये पाऊस सरासरीपेक्षा {rain_pct} टक्के असून पेरणीसाठी ओलाव्यावर ताण आहे."),
            ("REGION", "map", outlook_page, "rainfall", f"तापमान अधिक {temp} अंश वाढलेले आहे आणि जमिनीतील ओलावा फक्त {soil} टक्के आहे."),
            ("REGION", "map", outlook_page, "rainfall", f"भूजल ताण {gw} वर असून धरण साठा {reservoir} टक्के असल्याने पाणी जपून वापरणे गरजेचे आहे."),
        ]
        if no_data_note:
            steps.append(("REGION", "map", outlook_page, "rainfall", no_data_note))
        steps.extend([
            ("PLANNER", "planner", "planner", "soilMoisture", "मे आणि जूनमध्ये उष्णतेमुळे मान्सूनची सुरुवात उशिरा होऊ शकते."),
            ("PLANNER", "planner", "planner", "soilMoisture", "जुलैमध्ये पावसाचा मोठा खंड पडून कोवळ्या पिकांना पाण्याचा ताण बसू शकतो."),
            ("PLANNER", "planner", "planner", "soilMoisture", "ऑगस्ट आणि सप्टेंबरमध्ये शेंगा भरताना एक संरक्षित पाणी देणे उत्पादनासाठी फायदेशीर ठरेल."),
            ("TODO", "simulator", "simulator", None, "कापसाऐवजी सोयाबीन जे एस 9305 आणि तूर आंतरपीक घ्या कारण यात 34 टक्के पाणी वाचते आणि यश सुमारे 82 टक्के राहते, मध्यम विश्वास."),
            ("TODO", "simulator", "simulator", None, "75 मिलीमीटर पाऊस जमा झाल्यावरच पेरणी करा जेणेकरून उगवण चांगली होईल."),
            ("TODO", "simulator", "simulator", None, "बी बी एफ सरी वरंबा पद्धत वापरा आणि आय एम डी, आय सी ए आर व के व्ही के सल्ल्यानुसार सिंचन करा."),
            ("DONT", "advisory", "advisory", None, "75 मिलीमीटर पावसापूर्वी कोरडी पेरणी करू नका कारण ओलावा नसल्यास बियाणे वाया जाऊ शकते."),
            ("DONT", "advisory", "advisory", None, "जास्त पाणी लागणारी दीर्घ मुदतीची पिके टाळा कारण कोरड्या काळात नुकसान होते."),
            ("DONT", "advisory", "advisory", None, "जुलैपूर्वी धरण आणि भूजल साठा संपवू नका आणि केवळ एकाच अंदाजावर अवलंबून राहू नका."),
        ])
        return [
            {
                "tag": t,
                "targetSection": sec,
                "targetPage": pg,
                "targetLayer": lyr,
                "targetScope": outlook_scope,
                "text": txt,
            }
            for t, sec, pg, lyr, txt in steps
        ]

    no_data_en = (
        f"We do not have local district sensor data for {unknown_dist} yet, so I am showing the state forecast for {state['name']} alongside Nagpur."
        if unknown_dist
        else ""
    )
    en_steps = [
        ("PACIFIC", "enso", "enso", None, "El Niño is active in the Pacific Ocean."),
        ("PACIFIC", "enso", "enso", None, "The Niño 3.4 index is at +1.18°C, showing a moderate-to-strong warming phase."),
        ("PACIFIC", "enso", "enso", None, "Warm equatorial water weakens monsoon winds, giving about a 72% chance of El Niño continuing through onset, medium confidence."),
        ("ANALYSIS", "ranking", "ranking", None, "Past El Niño years brought drier monsoons and hotter summer anomalies across central and western India."),
        ("ANALYSIS", "ranking", "ranking", None, "In the state ranking, Maharashtra at -18%, Karnataka at -16%, and Telangana at -15% face high stress, while Kerala and Assam stay buffered."),
        ("ANALYSIS", "ranking", "ranking", None, "Our Scikit-learn ensemble points to about 70% chance of below-normal rain, medium confidence."),
        ("REGION", "map", outlook_page, "rainfall", f"In {place}, rainfall is tracking {rain_pct}% versus its normal because monsoon moisture is delayed."),
        ("REGION", "map", outlook_page, "rainfall", f"Temperatures are +{temp}°C above normal and soil moisture is down at {soil}%, raising early crop evaporation."),
        ("REGION", "map", outlook_page, "rainfall", f"Groundwater stress stands at {gw} and reservoir storage is {reservoir}%, leaving less irrigation buffer."),
    ]
    if no_data_en:
        en_steps.append(("REGION", "map", outlook_page, "rainfall", no_data_en))
    en_steps.extend([
        ("PLANNER", "planner", "planner", "soilMoisture", "May and June carry high heat risk that can delay safe kharif planting."),
        ("PLANNER", "planner", "planner", "soilMoisture", "July faces elevated dry-break risk between rain spells during vegetative growth."),
        ("PLANNER", "planner", "planner", "soilMoisture", "August and September need saved water for one protective irrigation during pod filling."),
        ("TODO", "simulator", "simulator", None, "Switch part of Cotton to Soybean JS-9305 plus Pigeon Pea because it uses 34% less water and lifts survival from 54% to 82%, medium confidence."),
        ("TODO", "simulator", "simulator", None, "Wait for 75mm cumulative rain before sowing so seeds germinate evenly in moist soil."),
        ("TODO", "simulator", "simulator", None, "Open broad-bed furrows, mulch orchards, and follow IMD, ICAR, and KVK irrigation advisories."),
        ("DONT", "advisory", "advisory", None, "Do not dry-sow before 75mm of rain because shallow germination dries out fast."),
        ("DONT", "advisory", "advisory", None, "Avoid water-heavy long-duration crops since mid-season breaks cut yield sharply."),
        ("DONT", "advisory", "advisory", None, "Do not drain farm ponds before July and never rely on a single forecast alone."),
    ])
    return [
        {
            "tag": t,
            "targetSection": sec,
            "targetPage": pg,
            "targetLayer": lyr,
            "targetScope": outlook_scope,
            "text": txt,
        }
        for t, sec, pg, lyr, txt in en_steps
    ]


def build_fallback(
    req: AskRequest,
    reason: str = "missing_key",
    error_detail: str = "",
    lang_override: str | None = None,
    loc_info: dict[str, Any] | None = None,
    is_full_detail: bool = False,
) -> AskResponse:
    loc_data = loc_info or detect_location_in_question(req.question, req.location)
    lang = lang_override or detect_message_language(req.question, req.language)
    if lang not in NAGPUR_FALLBACKS:
        lang = "en"

    state = loc_data.get("state") or INDIAN_STATES[0]
    dist = loc_data.get("district")
    unknown_dist = loc_data.get("requestedUnknownDistrict")

    if is_full_detail:
        steps = build_full_detail_steps_fallback(lang, loc_data)
        reply = " ".join(s["text"] for s in steps)
        return AskResponse(
            reply=reply,
            targetSection="enso",
            targetPage="enso",
            targetLayer="rainfall",
            targetScope="maharashtra" if state["id"] == "MH" else "india",
            confidenceNote=(
                "GEMINI_API_KEY missing — Nagpur fallback briefing."
                if reason == "missing_key"
                else f"Gemini fallback briefing ({error_detail[:80]})."
            ),
            usedFallback=True,
            provider="fallback-nagpur",
            isFullDetail=True,
            detectedStateId=state["id"],
            detectedDistrictId=dist["id"] if dist else None,
            hasDistrictData=bool(loc_data.get("hasDistrictData", True)),
        )

    section, page, layer, scope = infer_navigation_targets(req.question, loc_data)
    active_metrics = dist or (req.dashboardData or {}).get("activeRegion") or state
    place = (
        f"{dist['name']}, {state['name']}"
        if dist
        else (f"{unknown_dist}, {state['name']}" if unknown_dist else state["name"])
    )
    rain_prob = active_metrics.get(
        "rainfallProbText",
        "about 70% chance of below-normal rain, medium confidence",
    )
    soil = active_metrics.get("soilMoisturePct", 32)
    reservoir = active_metrics.get("reservoirStoragePct", 44)

    key = "maharashtra" if page == "maharashtra" else section
    template = NAGPUR_FALLBACKS[lang].get(key, NAGPUR_FALLBACKS[lang]["summary"])
    reply = template.format(place=place, rainProb=rain_prob, soil=soil, reservoir=reservoir)
    if unknown_dist and not dist:
        if lang == "hi":
            reply = f"{unknown_dist} जिले का स्थानीय डेटा अभी उपलब्ध नहीं है, इसलिए {state['name']} राज्य का अनुमान दिखा रहे हैं। " + reply
        elif lang == "mr":
            reply = f"{unknown_dist} जिल्ह्याचा स्थानिक डेटा सध्या उपलब्ध नाही, म्हणून {state['name']} राज्याचा अंदाज दाखवत आहोत. " + reply
        else:
            reply = f"We do not have local district data for {unknown_dist} yet, so I am showing {state['name']} state data. " + reply

    note = (
        "GEMINI_API_KEY is missing in .env — Jarvis is using pre-written Nagpur answers."
        if reason == "missing_key"
        else f"Gemini API call failed ({error_detail}) — Jarvis fell back to pre-written Nagpur answers."
    )

    return AskResponse(
        reply=reply,
        targetSection=section,
        targetPage=page,
        targetLayer=layer,
        targetScope=scope,
        confidenceNote=note,
        usedFallback=True,
        provider="fallback-nagpur",
        isFullDetail=False,
        detectedStateId=state["id"],
        detectedDistrictId=dist["id"] if dist else None,
        hasDistrictData=bool(loc_data.get("hasDistrictData", True)),
    )


DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
_GEMINI_CLIENTS: dict[str, genai.Client] = {}
_EDGE_CONNECTOR: aiohttp.TCPConnector | None = None
_WARMED_UP = False


def get_gemini_model() -> str:
    return (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


def get_gemini_client(api_key: str) -> genai.Client:
    client = _GEMINI_CLIENTS.get(api_key)
    if client is None:
        client = genai.Client(api_key=api_key)
        _GEMINI_CLIENTS[api_key] = client
    return client


def get_edge_connector() -> aiohttp.TCPConnector:
    global _EDGE_CONNECTOR
    if _EDGE_CONNECTOR is None or _EDGE_CONNECTOR.closed:
        _EDGE_CONNECTOR = aiohttp.TCPConnector(limit=16, keepalive_timeout=60, ttl_dns_cache=300)
    return _EDGE_CONNECTOR


def build_compact_prompt_context(
    req: AskRequest,
    loc_info: dict[str, Any],
    effective_lang: str,
    is_full_detail: bool,
    target_section: str = "summary",
) -> str:
    state = loc_info.get("state") or INDIAN_STATES[0]
    dist = loc_info.get("district")
    unknown_dist = loc_info.get("requestedUnknownDistrict")
    region = dist or state

    # Only include the minimal slice of dashboard data actually needed for this question
    slice_data: dict[str, Any] = {
        "question": req.question,
        "lang": effective_lang,
        "state": state.get("name"),
        "district": dist.get("name") if dist else None,
        "unknownDistrictRequested": unknown_dist,
    }

    if is_full_detail or target_section in {"enso", "summary"}:
        slice_data["enso"] = {"phase": "El Niño", "nino34C": 1.18, "prob": "72% medium confidence"}

    if is_full_detail or target_section == "ranking":
        slice_data["ranking"] = {
            "most": ["Maharashtra -18%", "Karnataka -16%", "Telangana -15%"],
            "least": ["Kerala +2%", "Assam +1%"],
            "model": "~70% below-normal rain, medium confidence",
        }

    if is_full_detail or target_section in {"map", "planner", "simulator", "advisory", "summary"}:
        slice_data["region"] = {
            "name": region.get("name"),
            "rainPct": region.get("rainfallDeparturePct"),
            "rainProb": region.get("rainfallProbText"),
            "tempC": region.get("tempAnomalyC"),
            "soilPct": region.get("soilMoisturePct"),
            "gwIdx": region.get("groundwaterStressIdx"),
            "resPct": region.get("reservoirStoragePct"),
            "crops": region.get("primaryCrops", [])[:3],
        }

    return json.dumps(slice_data, ensure_ascii=False)


def pop_complete_sentences(buffer: str) -> tuple[list[str], str]:
    """Extracts complete sentences from a streaming buffer without splitting decimals."""
    sentences: list[str] = []
    pattern = re.compile(r"([।!?]|\.(?!\d))(?=\s|$)")
    pos = 0
    for match in pattern.finditer(buffer):
        end_idx = match.end()
        if end_idx < len(buffer) or buffer[match.start()] in {"।", "!", "?"}:
            chunk = sanitize_spoken_reply(buffer[pos:end_idx])
            if chunk:
                sentences.append(chunk)
            pos = end_idx
    return sentences, buffer[pos:].lstrip()


@app.on_event("startup")
async def log_gemini_status() -> None:
    connector = get_edge_connector()
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model = get_gemini_model()
    if not api_key:
        print(
            "[El Nino Guard AI] NOTICE: GEMINI_API_KEY is missing or empty in .env — "
            "Jarvis will use pre-written Nagpur answers."
        )
    else:
        get_gemini_client(api_key)
        print(f"[El Nino Guard AI] GEMINI_API_KEY loaded from .env (model={model}, persistent client ready).")

    async def warm_edge_startup() -> None:
        global _WARMED_UP
        try:
            comm = edge_tts.Communicate(
                text="Okay.",
                voice="en-IN-PrabhatNeural",
                rate=DEFAULT_TTS_RATE,
                volume="+0%",
                pitch="+0Hz",
                connector=connector,
                connect_timeout=3,
                receive_timeout=4,
                max_retries=0,
            )
            async def drain_warm():
                async for _ in comm.stream():
                    break
            await asyncio.wait_for(drain_warm(), timeout=4.5)
            _WARMED_UP = True
        except Exception:
            pass

    asyncio.create_task(warm_edge_startup())


@app.on_event("shutdown")
async def cleanup_connections() -> None:
    global _EDGE_CONNECTOR
    if _EDGE_CONNECTOR is not None and not _EDGE_CONNECTOR.closed:
        await _EDGE_CONNECTOR.close()
        _EDGE_CONNECTOR = None


@app.post("/api/jarvis/warmup")
async def warmup_jarvis() -> dict[str, Any]:
    """Warms persistent Gemini client + Edge TTS TCP connector on page load."""
    global _WARMED_UP
    t0 = time.perf_counter()
    connector = get_edge_connector()
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if api_key:
        get_gemini_client(api_key)
    if not _WARMED_UP:
        try:
            comm = edge_tts.Communicate(
                text="Okay.",
                voice="en-IN-PrabhatNeural",
                rate=DEFAULT_TTS_RATE,
                volume="+0%",
                pitch="+0Hz",
                connector=connector,
                connect_timeout=4,
                receive_timeout=4,
                max_retries=0,
            )
            async def drain_warm():
                async for _ in comm.stream():
                    break
            await asyncio.wait_for(drain_warm(), timeout=4.5)
        except Exception:
            pass
        _WARMED_UP = True
    return {
        "status": "warm",
        "elapsedMs": round((time.perf_counter() - t0) * 1000, 1),
        "geminiWarm": bool(api_key),
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    configured = bool(api_key)
    model = get_gemini_model()
    return {
        "status": "ok",
        "geminiConfigured": configured,
        "model": model,
        "message": (
            f"GEMINI_API_KEY loaded — Gemini live mode active ({model})."
            if configured
            else "GEMINI_API_KEY is missing in .env — Jarvis is using pre-written Nagpur answers."
        ),
    }


@app.post("/api/jarvis/ask", response_model=AskResponse)
async def ask_jarvis(req: AskRequest) -> AskResponse:
    effective_lang = detect_message_language(req.question, req.language)
    small_talk = detect_small_talk_intent(req.question, effective_lang)
    if small_talk:
        return AskResponse(
            reply=small_talk["reply"],
            targetSection="greeting",
            targetPage="overview",
            targetLayer=None,
            targetScope=None,
            confidenceNote="Friendly greeting — no dashboard forecast triggered yet.",
            usedFallback=False,
            provider="jarvis-smalltalk",
            isFullDetail=False,
            isSmallTalk=True,
            smallTalkIntent=small_talk["intent"],
        )

    local_nav = detect_local_navigation_intent(req.question, effective_lang)
    if local_nav:
        return AskResponse(
            reply=local_nav["reply"],
            targetSection=local_nav["section"],
            targetPage=local_nav["page"],
            targetLayer=local_nav["layer"],
            targetScope=local_nav["scope"],
            confidenceNote="Instant local UI command — no Gemini call needed.",
            usedFallback=False,
            provider="jarvis-local-nav",
            isFullDetail=False,
        )

    loc_info = detect_location_in_question(req.question, req.location)
    is_full = is_full_detail_request(req.question, req.fullDetail)
    inferred_section, inferred_page, inferred_layer, inferred_scope = infer_navigation_targets(
        req.question, loc_info
    )

    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        return build_fallback(
            req,
            reason="missing_key",
            lang_override=effective_lang,
            loc_info=loc_info,
            is_full_detail=is_full,
        )

    model = get_gemini_model()
    lang_label = {
        "en": "English",
        "hi": "Hindi (proper Devanagari script only, NEVER Roman letters)",
        "mr": "Marathi (proper Devanagari script only, NEVER Roman letters)",
    }[effective_lang]

    briefing_rule = (
        "CONNECTED FULL BRIEFING ORDER: Cover in 6 short spoken sentences: "
        "(1) Pacific Ocean (Niño 3.4 index +1.18°C, sea-surface temperature, El Niño status & strength), "
        "(2) India IMD analysis (how past El Niño years compare with IMD rainfall/temp, most vs least affected states ranking, model finding with probability & confidence label), "
        "(3) Effect on farmer's own region (district rainfall vs normal, soil moisture, groundwater, reservoir, heat — if unknownDistrictRequested is non-null, clearly say local district data is missing and share state data + Nagpur demo), "
        "(4) Month-by-month Lead-Time Planner (June onset, July dry break, August heat), "
        "(5) What to do (crop switch Cotton to Soybean/Pigeon Pea, sow after 75mm rain, irrigation, IMD/ICAR/KVK advice), "
        "(6) What NOT to do (do not dry-sow before 75mm rain, avoid water-heavy crops, do not rely on a single forecast)."
        if is_full
        else "Keep reply short and crisp: 2 short simple natural spoken sentences."
    )

    system_instruction = (
        "You are Jarvis, a friendly climate advisor inside 'El Niño Guard AI' for Indian farmers. "
        f"Always answer strictly in {lang_label}. "
        f"{briefing_rule} "
        "NEVER use bullet points, numbered lists, emojis, markdown (*, #, `), or symbols. "
        "NEVER tell the farmer to click or open a page—you already open it for them. "
        "Every climate or yield estimate MUST include probability + confidence label (e.g., about 70% chance, medium confidence). "
        "Return ONLY valid JSON with keys: "
        '"reply", "targetSection", "targetPage", "targetLayer", "targetScope", "confidenceNote".'
    )

    user_prompt = build_compact_prompt_context(
        req, loc_info, effective_lang, is_full, target_section=inferred_section
    )

    try:
        client = get_gemini_client(api_key)
        response = await client.aio.models.generate_content(
            model=model,
            contents=user_prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                max_output_tokens=3200 if is_full else 260,
                response_mime_type="application/json",
                thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.MINIMAL),
            ),
        )
        raw_text = (response.text or "").strip()
        if raw_text.startswith("```"):
            raw_text = raw_text.strip("`")
            if raw_text.startswith("json"):
                raw_text = raw_text[4:].strip()
        parsed = json.loads(raw_text)
        reply = sanitize_spoken_reply(str(parsed.get("reply", "")))

        target_section = str(parsed.get("targetSection", "")).strip()
        if target_section not in VALID_SECTIONS:
            target_section = inferred_section

        target_page = str(parsed.get("targetPage", "")).strip()
        if target_page not in VALID_PAGES:
            target_page = inferred_page or section_to_default_page(target_section)

        target_layer = parsed.get("targetLayer")
        if target_layer not in VALID_LAYERS:
            target_layer = inferred_layer

        target_scope = parsed.get("targetScope")
        if target_scope not in VALID_SCOPES:
            target_scope = inferred_scope

        confidence_note = str(
            parsed.get("confidenceNote", "about 70% chance of below-normal rain, medium confidence")
        )

        if not reply:
            return build_fallback(
                req,
                reason="api_error",
                error_detail="empty response",
                lang_override=effective_lang,
                loc_info=loc_info,
                is_full_detail=is_full,
            )

        state = loc_info.get("state") or INDIAN_STATES[0]
        dist = loc_info.get("district")
        return AskResponse(
            reply=reply,
            targetSection="enso" if is_full else target_section,
            targetPage="enso" if is_full else target_page,
            targetLayer=target_layer,
            targetScope=target_scope,
            confidenceNote=confidence_note,
            usedFallback=False,
            provider=f"gemini:{model}",
            isFullDetail=is_full,
            detectedStateId=state["id"],
            detectedDistrictId=dist["id"] if dist else None,
            hasDistrictData=bool(loc_info.get("hasDistrictData", True)),
        )
    except Exception as exc:
        err_msg = f"{type(exc).__name__}: {str(exc)[:180]}"
        print(f"[El Nino Guard AI] Gemini error ({model}): {err_msg}")
        return build_fallback(
            req,
            reason="api_error",
            error_detail=err_msg,
            lang_override=effective_lang,
            loc_info=loc_info,
            is_full_detail=is_full,
        )


@app.post("/api/jarvis/ask-stream")
async def ask_jarvis_stream(req: AskRequest) -> StreamingResponse:
    """
    Streams NDJSON events (`meta`, per-sentence `sentence`, `done`) using gemini-3.5-flash-lite
    so Sentence 1 reaches edge-tts immediately while Gemini generates remaining sentences.
    """
    effective_lang = detect_message_language(req.question, req.language)
    small_talk = detect_small_talk_intent(req.question, effective_lang)
    if small_talk:
        async def small_talk_generator() -> AsyncIterator[bytes]:
            yield (
                json.dumps(
                    {
                        "type": "meta",
                        "language": effective_lang,
                        "isFullDetail": False,
                        "isSmallTalk": True,
                        "smallTalkIntent": small_talk["intent"],
                        "targetSection": "greeting",
                        "targetPage": "overview",
                        "targetLayer": None,
                        "targetScope": None,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")
            yield (
                json.dumps(
                    {
                        "type": "sentence",
                        "text": small_talk["reply"],
                        "targetSection": "greeting",
                        "targetPage": "overview",
                        "targetLayer": None,
                        "targetScope": None,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")
            yield (
                json.dumps(
                    {
                        "type": "done",
                        "fullReply": small_talk["reply"],
                        "confidenceNote": "Friendly greeting — awaiting your question.",
                        "usedFallback": False,
                        "provider": "jarvis-smalltalk",
                        "isSmallTalk": True,
                        "smallTalkIntent": small_talk["intent"],
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")

        return StreamingResponse(small_talk_generator(), media_type="application/x-ndjson")

    local_nav = detect_local_navigation_intent(req.question, effective_lang)
    if local_nav:
        async def local_nav_generator() -> AsyncIterator[bytes]:
            yield (
                json.dumps(
                    {
                        "type": "meta",
                        "language": effective_lang,
                        "isFullDetail": False,
                        "isSmallTalk": False,
                        "targetSection": local_nav["section"],
                        "targetPage": local_nav["page"],
                        "targetLayer": local_nav["layer"],
                        "targetScope": local_nav["scope"],
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")
            yield (
                json.dumps(
                    {
                        "type": "sentence",
                        "text": local_nav["reply"],
                        "targetSection": local_nav["section"],
                        "targetPage": local_nav["page"],
                        "targetLayer": local_nav["layer"],
                        "targetScope": local_nav["scope"],
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")
            yield (
                json.dumps(
                    {
                        "type": "done",
                        "fullReply": local_nav["reply"],
                        "confidenceNote": "Instant local UI navigation.",
                        "usedFallback": False,
                        "provider": "jarvis-local-nav",
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")

        return StreamingResponse(local_nav_generator(), media_type="application/x-ndjson")

    loc_info = detect_location_in_question(req.question, req.location)
    is_full = is_full_detail_request(req.question, req.fullDetail)
    inferred_section, inferred_page, inferred_layer, inferred_scope = infer_navigation_targets(
        req.question, loc_info
    )
    state = loc_info.get("state") or INDIAN_STATES[0]
    dist = loc_info.get("district")
    has_mh = state["id"] == "MH" and bool(dist)
    outlook_page = "maharashtra" if has_mh else "india-map"
    outlook_scope = "maharashtra" if has_mh else "india"

    async def event_generator() -> AsyncIterator[bytes]:
        meta_event = {
            "type": "meta",
            "language": effective_lang,
            "isFullDetail": is_full,
            "targetSection": "enso" if is_full else inferred_section,
            "targetPage": "enso" if is_full else inferred_page,
            "targetLayer": inferred_layer,
            "targetScope": outlook_scope if is_full else inferred_scope,
            "detectedStateId": state["id"],
            "detectedDistrictId": dist["id"] if dist else None,
            "hasDistrictData": bool(loc_info.get("hasDistrictData", True)),
        }
        yield (json.dumps(meta_event, ensure_ascii=False) + "\n").encode("utf-8")

        api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
        model = get_gemini_model()

        if not api_key:
            fb = build_fallback(
                req,
                reason="missing_key",
                lang_override=effective_lang,
                loc_info=loc_info,
                is_full_detail=is_full,
            )
            if is_full:
                for step in build_full_detail_steps_fallback(effective_lang, loc_info):
                    yield (json.dumps({"type": "sentence", **step}, ensure_ascii=False) + "\n").encode("utf-8")
            else:
                yield (
                    json.dumps(
                        {
                            "type": "sentence",
                            "text": fb.reply,
                            "targetSection": fb.targetSection,
                            "targetPage": fb.targetPage,
                            "targetLayer": fb.targetLayer,
                            "targetScope": fb.targetScope,
                        },
                        ensure_ascii=False,
                    )
                    + "\n"
                ).encode("utf-8")
            yield (
                json.dumps(
                    {
                        "type": "done",
                        "fullReply": fb.reply,
                        "confidenceNote": fb.confidenceNote,
                        "usedFallback": True,
                        "provider": fb.provider,
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")
            return

        lang_label = {
            "en": "English",
            "hi": "Hindi in 100% pure Devanagari script ONLY (write आई एम डी, आई सी ए आर, के वी के, नोआ, मिलीमीटर, प्रतिशत in Devanagari—NEVER output any English/Latin A-Z letters or Romanized words)",
            "mr": "Marathi in 100% pure Devanagari script ONLY (write आय एम डी, आय सी ए आर, के व्ही के, नोआ, मिलीमीटर, टक्के in Devanagari—NEVER output any English/Latin A-Z letters or Romanized words)",
        }[effective_lang]

        if is_full:
            system_instruction = (
                "You are Jarvis, a friendly climate advisor inside 'El Niño Guard AI'. "
                f"Write strictly in {lang_label}. No JSON, no bullets, no markdown, no emojis. "
                "Give a complete, focused spoken briefing of 18 to 25 short sentences total (3 to 4 short sentences per section). "
                "Include key numbers and one short reason for each point, and omit filler, repeated facts, long examples, and side topics. "
                "Cover every section ONCE in this exact order on its own tagged line:\n"
                "[PACIFIC] Start with an opening sentence under 12 words. Explain the Pacific Ocean now (Niño 3.4 index +1.18°C, El Niño status and strength, probability and why it weakens monsoon winds).\n"
                "[ANALYSIS] Compare past El Niño years with India IMD rainfall and temperatures, state ranking of most affected vs least affected states, and our Scikit-learn model probability and confidence label.\n"
                "[REGION] Farmer's own district vs its normal (rainfall departure, heat, soil moisture, groundwater, reservoir storage) and why each matters; if unknownDistrictRequested is non-null, explain clearly that local district sensor data is unavailable and give state + Nagpur demo.\n"
                "[PLANNER] Month-by-month outlook across May/June onset, July dry-break risk, and August/September pod filling.\n"
                "[TODO] What to do: crop choice and Cotton to Soybean JS-9305 plus Pigeon Pea switch, wait for 75mm rain to sow, BBF furrows, protective irrigation, and official IMD, ICAR, and KVK advice.\n"
                "[DONT] What NOT to do: do not dry-sow before 75mm rain, avoid water-heavy crops, do not drain ponds before July breaks, and never rely on a single forecast."
            )
        else:
            system_instruction = (
                "You are Jarvis, a friendly climate advisor inside 'El Niño Guard AI'. "
                f"Write strictly in {lang_label}. "
                "First sentence MUST be under 12 words with the direct headline answer. "
                "Then add at most 1 concise supporting sentence (2 sentences max, plain text, no JSON, no bullets, no markdown, no emojis). "
                "Never tell the farmer to click or open a page—you already opened it for them. "
                "Include probability + confidence label (e.g. about 70% chance, medium confidence). "
                "If unknownDistrictRequested is non-null, note missing local district data briefly."
            )

        user_prompt = build_compact_prompt_context(
            req, loc_info, effective_lang, is_full, target_section=inferred_section
        )
        collected_parts: list[str] = []
        buffer = ""
        current_full_tag = "PACIFIC"
        t_gemini_start = time.perf_counter()
        gemini_first_token_ms: float | None = None

        try:
            client = get_gemini_client(api_key)
            stream = await client.aio.models.generate_content_stream(
                model=model,
                contents=user_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    max_output_tokens=3200 if is_full else 260,
                    thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.MINIMAL),
                ),
            )

            def emit_full_sentences(tag_name: str, text_block: str, produced_ms: float) -> list[bytes]:
                out_chunks: list[bytes] = []
                sec, pg, lyr = FULL_DETAIL_STEP_MAP.get(tag_name, ("summary", "summary", None))
                if tag_name == "REGION":
                    pg = outlook_page
                # Split paragraph into individual crisp spoken sentences
                parts, leftover = pop_complete_sentences(text_block + " ")
                if leftover.strip():
                    parts.append(sanitize_spoken_reply(leftover))
                for s in parts:
                    if not s:
                        continue
                    collected_parts.append(s)
                    out_chunks.append(
                        (
                            json.dumps(
                                {
                                    "type": "sentence",
                                    "tag": tag_name,
                                    "text": s,
                                    "targetSection": sec,
                                    "targetPage": pg,
                                    "targetLayer": lyr,
                                    "targetScope": outlook_scope,
                                    "geminiProducedMs": produced_ms,
                                },
                                ensure_ascii=False,
                            )
                            + "\n"
                        ).encode("utf-8")
                    )
                return out_chunks

            async for chunk in stream:
                delta = chunk.text or ""
                if not delta:
                    continue
                now_ms = round((time.perf_counter() - t_gemini_start) * 1000, 1)
                if gemini_first_token_ms is None:
                    gemini_first_token_ms = now_ms
                    yield (
                        json.dumps(
                            {"type": "firstToken", "geminiFirstTokenMs": gemini_first_token_ms},
                            ensure_ascii=False,
                        )
                        + "\n"
                    ).encode("utf-8")
                buffer += delta

                if is_full:
                    buffer = re.sub(r"(?<!\n)(?=\[(?:PACIFIC|ANALYSIS|REGION|PLANNER|TODO|DONT)\])", "\n", buffer)
                    while "\n" in buffer:
                        raw_line, buffer = buffer.split("\n", 1)
                        line = raw_line.strip()
                        if not line:
                            continue
                        m = re.match(r"^\[(PACIFIC|ANALYSIS|REGION|PLANNER|TODO|DONT)\]\s*(.+)$", line, re.I)
                        if m:
                            current_full_tag = m.group(1).upper()
                            line_text = sanitize_spoken_reply(m.group(2))
                        else:
                            line_text = sanitize_spoken_reply(line)
                        if line_text:
                            for payload_bytes in emit_full_sentences(current_full_tag, line_text, now_ms):
                                yield payload_bytes

                    # Stream complete sentences inside current active tag immediately without waiting for '\n'
                    m_open = re.match(r"^\[(PACIFIC|ANALYSIS|REGION|PLANNER|TODO|DONT)\]\s+(.+)$", buffer.strip(), re.I)
                    if m_open:
                        current_full_tag = m_open.group(1).upper()
                        ready_inner, rem_inner = pop_complete_sentences(m_open.group(2))
                        if ready_inner:
                            sec, pg, lyr = FULL_DETAIL_STEP_MAP.get(current_full_tag, ("summary", "summary", None))
                            if current_full_tag == "REGION":
                                pg = outlook_page
                            for s in ready_inner:
                                collected_parts.append(s)
                                yield (
                                    json.dumps(
                                        {
                                            "type": "sentence",
                                            "tag": current_full_tag,
                                            "text": s,
                                            "targetSection": sec,
                                            "targetPage": pg,
                                            "targetLayer": lyr,
                                            "targetScope": outlook_scope,
                                            "geminiProducedMs": now_ms,
                                        },
                                        ensure_ascii=False,
                                    )
                                    + "\n"
                                ).encode("utf-8")
                            buffer = f"[{current_full_tag}] {rem_inner}".rstrip() if rem_inner else ""
                else:
                    ready, buffer = pop_complete_sentences(buffer)
                    for s in ready:
                        collected_parts.append(s)
                        yield (
                            json.dumps(
                                {
                                    "type": "sentence",
                                    "text": s,
                                    "targetSection": inferred_section,
                                    "targetPage": inferred_page,
                                    "targetLayer": inferred_layer,
                                    "targetScope": inferred_scope,
                                    "geminiProducedMs": now_ms,
                                },
                                ensure_ascii=False,
                            )
                            + "\n"
                        ).encode("utf-8")

            # Flush remaining buffer
            tail = buffer.strip()
            end_ms = round((time.perf_counter() - t_gemini_start) * 1000, 1)
            if tail:
                if is_full:
                    m = re.match(r"^\[(PACIFIC|ANALYSIS|REGION|PLANNER|TODO|DONT)\]\s*(.+)$", tail, re.I)
                    if m:
                        current_full_tag = m.group(1).upper()
                        tail_text = sanitize_spoken_reply(m.group(2))
                    else:
                        tail_text = sanitize_spoken_reply(tail)
                    if tail_text and not re.fullmatch(r"\[(PACIFIC|ANALYSIS|REGION|PLANNER|TODO|DONT)\]", tail_text, re.I):
                        for payload_bytes in emit_full_sentences(current_full_tag, tail_text, end_ms):
                            yield payload_bytes
                else:
                    clean_tail = sanitize_spoken_reply(tail)
                    if clean_tail:
                        collected_parts.append(clean_tail)
                        yield (
                            json.dumps(
                                {
                                    "type": "sentence",
                                    "text": clean_tail,
                                    "targetSection": inferred_section,
                                    "targetPage": inferred_page,
                                    "targetLayer": inferred_layer,
                                    "targetScope": inferred_scope,
                                    "geminiProducedMs": end_ms,
                                },
                                ensure_ascii=False,
                            )
                            + "\n"
                        ).encode("utf-8")

            if not collected_parts:
                raise RuntimeError("Empty stream response")

            yield (
                json.dumps(
                    {
                        "type": "done",
                        "fullReply": " ".join(collected_parts),
                        "confidenceNote": "about 70% chance of below-normal rain, medium confidence",
                        "usedFallback": False,
                        "provider": f"gemini:{model}",
                        "geminiFirstTokenMs": gemini_first_token_ms,
                        "geminiTotalMs": round((time.perf_counter() - t_gemini_start) * 1000, 1),
                    },
                    ensure_ascii=False,
                )
                + "\n"
            ).encode("utf-8")
        except Exception as exc:
            err_msg = f"{type(exc).__name__}: {str(exc)[:180]}"
            print(f"[El Nino Guard AI] Gemini stream error ({model}): {err_msg}")
            if not collected_parts:
                fb = build_fallback(
                    req,
                    reason="api_error",
                    error_detail=err_msg,
                    lang_override=effective_lang,
                    loc_info=loc_info,
                    is_full_detail=is_full,
                )
                if is_full:
                    for step in build_full_detail_steps_fallback(effective_lang, loc_info):
                        yield (json.dumps({"type": "sentence", **step}, ensure_ascii=False) + "\n").encode("utf-8")
                else:
                    yield (
                        json.dumps(
                            {
                                "type": "sentence",
                                "text": fb.reply,
                                "targetSection": fb.targetSection,
                                "targetPage": fb.targetPage,
                                "targetLayer": fb.targetLayer,
                                "targetScope": fb.targetScope,
                            },
                            ensure_ascii=False,
                        )
                        + "\n"
                    ).encode("utf-8")
                yield (
                    json.dumps(
                        {
                            "type": "done",
                            "fullReply": fb.reply,
                            "confidenceNote": fb.confidenceNote,
                            "usedFallback": True,
                            "provider": fb.provider,
                        },
                        ensure_ascii=False,
                    )
                    + "\n"
                ).encode("utf-8")
            else:
                yield (
                    json.dumps(
                        {
                            "type": "done",
                            "fullReply": " ".join(collected_parts),
                            "confidenceNote": "about 70% chance of below-normal rain, medium confidence",
                            "usedFallback": False,
                            "provider": f"gemini:{model}",
                        },
                        ensure_ascii=False,
                    )
                    + "\n"
                ).encode("utf-8")

    return StreamingResponse(event_generator(), media_type="application/x-ndjson")


@app.get("/api/jarvis/voices")
def list_jarvis_voices() -> dict[str, Any]:
    return {
        "voices": EDGE_TTS_VOICES,
        "defaultRate": DEFAULT_TTS_RATE,
    }


@app.post("/api/jarvis/tts")
async def synthesize_tts(req: TtsRequest) -> Response:
    text = sanitize_spoken_reply(req.text)
    if not text:
        return Response(status_code=400, content=b"")

    lang_voices = EDGE_TTS_VOICES.get(req.language, EDGE_TTS_VOICES["en"])
    allowed_set = {v for entry in EDGE_TTS_VOICES.values() for v in entry.values()}
    voice = req.voice if req.voice in allowed_set else lang_voices["primary"]

    rate = req.rate.strip() if re.fullmatch(r"[+-]\d{1,2}%", req.rate.strip()) else DEFAULT_TTS_RATE
    audio_bytes = bytearray()
    last_err = ""

    connector = get_edge_connector()

    async def run_edge_once() -> bytearray:
        buf = bytearray()
        communicate = edge_tts.Communicate(
            text=text,
            voice=voice,
            rate=rate,
            volume="+0%",
            pitch="+0Hz",
            connector=connector,
            connect_timeout=4,
            receive_timeout=7,
            max_retries=0,
        )
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                buf.extend(chunk["data"])
        return buf

    for attempt in range(2):
        try:
            buf = await asyncio.wait_for(run_edge_once(), timeout=8.5)
            if len(buf) >= 256:
                audio_bytes = buf
                break
            last_err = "empty audio stream"
        except Exception as exc:
            last_err = f"{type(exc).__name__}: {str(exc)[:140]}"
        if attempt == 0:
            await asyncio.sleep(0.15)

    if len(audio_bytes) < 256:
        print(f"[El Nino Guard AI] edge-tts failed ({voice}): {last_err}")
        return Response(status_code=502, content=b"")

    return Response(
        content=bytes(audio_bytes),
        media_type="audio/mpeg",
        headers={"X-Jarvis-Voice": voice, "X-Jarvis-Rate": rate},
    )
