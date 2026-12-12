/**
 * Procedural animation state machine for Minecraft Jarvis built on skinview3d's PlayerObject.
 *
 * Credits & Licenses:
 * - skinview3d PlayerObject (MIT License): https://github.com/bs-community/skinview3d
 * - Procedural sinusoidal animation concepts inspired by Project God: https://github.com/aykhanium/project-god
 */
import * as THREE from 'three';
import type { PlayerObject } from 'skinview3d';

export type JarvisPoseState = 'idle' | 'walking' | 'talking' | 'sitting' | 'sleeping';
export type IdleMicroAction = 'look_around' | 'wave' | 'stretch';
export type TalkGestureMode = 'emphasize' | 'point_card' | 'open_palm' | 'nod';

interface PoseTargets {
  playerPosY: number;
  playerRotX: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  rightArmRotX: number;
  rightArmRotZ: number;
  leftArmRotX: number;
  leftArmRotZ: number;
  rightLegRotX: number;
  leftLegRotX: number;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export class JarvisStateMachine {
  state: JarvisPoseState = 'idle';
  idleMicroAction: IdleMicroAction = 'look_around';
  talkGesture: TalkGestureMode = 'emphasize';
  /** Positive = card is to Jarvis's right; negative = card is to Jarvis's left */
  cardSideDirection = -1;
  elapsed = 0;
  stateElapsed = 0;
  speechEnergy = 0;
  isAudioActive = false;
  greetingTimer = 0;
  nodTimer = 0;
  targetYaw = 0.18;
  currentYaw = 0.18;

  transitionTo(next: JarvisPoseState): void {
    if (this.state === next) return;
    this.state = next;
    this.stateElapsed = 0;
    if (next !== 'talking') {
      this.speechEnergy = 0;
      this.isAudioActive = false;
      this.nodTimer = 0;
    }
  }

  setIdleMicroAction(action: IdleMicroAction): void {
    this.idleMicroAction = action;
    this.stateElapsed = 0;
  }

  setTalkGesture(gesture: TalkGestureMode, cardSideDir = -1): void {
    this.talkGesture = gesture;
    this.cardSideDirection = cardSideDir;
  }

  /**
   * Drives mouth, head nod, and arm emphasis gestures directly from live playing audio RMS/pulses.
   */
  setLiveAudioLevel(level: number, active: boolean): void {
    this.isAudioActive = active;
    if (!active) {
      this.speechEnergy = 0;
      return;
    }
    this.speechEnergy = Math.min(1.0, Math.max(0.08, level));
  }

  pulseSpeech(strength = 1.0): void {
    this.isAudioActive = true;
    this.speechEnergy = Math.min(1.0, Math.max(this.speechEnergy, strength));
  }

  triggerSentenceEndNod(durationSec = 0.48): void {
    this.nodTimer = Math.max(this.nodTimer, durationSec);
  }

  triggerGreetingWave(durationSec = 2.4): void {
    this.greetingTimer = Math.max(this.greetingTimer, durationSec);
  }

  /**
   * Immediately wakes Jarvis from sleeping or sitting and turns him toward the farmer.
   */
  wake(): boolean {
    this.targetYaw = 0.08;
    if (this.state === 'sleeping' || this.state === 'sitting') {
      this.transitionTo('idle');
      return true;
    }
    return false;
  }

  setFacingYaw(yaw: number): void {
    this.targetYaw = yaw;
  }

  isMouthOpen(): boolean {
    return this.state === 'talking' && this.isAudioActive && this.speechEnergy > 0.24;
  }

  private computeTargets(walkSpeedRatio: number): PoseTargets {
    const t = this.elapsed;

    const base: PoseTargets = {
      playerPosY: 0,
      playerRotX: 0,
      headRotX: 0,
      headRotY: 0,
      headRotZ: 0,
      rightArmRotX: 0,
      rightArmRotZ: -0.06,
      leftArmRotX: 0,
      leftArmRotZ: 0.06,
      rightLegRotX: 0,
      leftLegRotX: 0,
    };

    switch (this.state) {
      case 'walking': {
        const speed = Math.max(0.4, Math.min(1.35, walkSpeedRatio));
        const swing = Math.sin(t * 7.6);
        base.rightArmRotX = -swing * 0.62 * speed;
        base.leftArmRotX = swing * 0.62 * speed;
        base.rightLegRotX = swing * 0.72 * speed;
        base.leftLegRotX = -swing * 0.72 * speed;
        base.playerPosY = Math.abs(Math.sin(t * 7.6)) * 0.9 * speed;
        base.headRotX = -0.05 + Math.sin(t * 3.8) * 0.04;
        base.headRotY = Math.sin(t * 1.9) * 0.07;
        break;
      }

      case 'talking': {
        if (!this.isAudioActive && this.nodTimer <= 0 && this.greetingTimer <= 0) {
          // Relax arms & head immediately when audio stops playing
          base.rightArmRotZ = -0.06;
          base.leftArmRotZ = 0.06;
          base.headRotY = Math.sin(t * 0.6) * 0.06;
          break;
        }

        const amp = this.speechEnergy;
        const swingA = Math.sin(t * 7.2);
        const swingB = Math.cos(t * 5.3);

        if (this.talkGesture === 'point_card') {
          // Point arm clearly toward the card side while speaking
          if (this.cardSideDirection >= 0) {
            base.leftArmRotX = -1.25 - amp * 0.16;
            base.leftArmRotZ = 0.42 + swingA * 0.08 * amp;
            base.rightArmRotX = -0.32 + swingB * 0.16 * amp;
            base.rightArmRotZ = -0.14;
            base.headRotY = -0.16 + Math.sin(t * 2.2) * 0.08;
          } else {
            base.rightArmRotX = -1.25 - amp * 0.16;
            base.rightArmRotZ = -0.42 - swingA * 0.08 * amp;
            base.leftArmRotX = -0.32 + swingB * 0.16 * amp;
            base.leftArmRotZ = 0.14;
            base.headRotY = 0.16 + Math.sin(t * 2.2) * 0.08;
          }
        } else if (this.talkGesture === 'open_palm') {
          // Welcoming open-palm question gesture on both arms
          base.rightArmRotX = -0.88 + swingA * (0.08 + 0.18 * amp);
          base.rightArmRotZ = -0.38 - 0.12 * amp;
          base.leftArmRotX = -0.82 - swingA * (0.08 + 0.14 * amp);
          base.leftArmRotZ = 0.38 + 0.12 * amp;
          base.headRotZ = Math.sin(t * 2.1) * 0.09;
          base.headRotY = Math.sin(t * 1.6) * 0.12;
        } else {
          // Emphasize words with crisp small arm swings & natural head motion
          base.rightArmRotX = -0.58 + swingA * (0.14 + 0.44 * amp);
          base.rightArmRotZ = -0.16 - 0.12 * amp;
          base.leftArmRotX = -0.34 + swingB * (0.1 + 0.24 * amp);
          base.leftArmRotZ = 0.14 + 0.08 * amp;
          base.headRotY = Math.sin(t * 2.3) * 0.15;
          base.headRotZ = Math.sin(t * 1.8) * 0.07 * amp;
        }

        // Emphasis head bounce + crisp end-of-sentence nod
        if (this.nodTimer > 0) {
          base.headRotX = 0.28 * Math.sin((this.nodTimer / 0.48) * Math.PI);
        } else {
          base.headRotX = -0.04 + Math.sin(t * 8.2) * (0.05 + 0.14 * amp);
        }

        base.playerPosY = Math.abs(Math.sin(t * 3.8)) * 0.22 * (0.2 + amp);

        if (this.greetingTimer > 0) {
          base.rightArmRotX = -2.35 + Math.sin(t * 5.8) * 0.2;
          base.rightArmRotZ = -0.25 + Math.sin(t * 5.8) * 0.28;
        }
        break;
      }

      case 'sitting': {
        base.playerPosY = -5.6;
        base.rightLegRotX = -1.35;
        base.leftLegRotX = -1.35;
        base.rightArmRotX = -0.36 + Math.sin(t * 1.3) * 0.04;
        base.leftArmRotX = -0.36 - Math.sin(t * 1.3) * 0.04;
        base.rightArmRotZ = -0.1;
        base.leftArmRotZ = 0.1;
        base.headRotX = 0.06 + Math.sin(t * 1.1) * 0.04;
        base.headRotY = Math.sin(t * 0.65) * 0.22;
        break;
      }

      case 'sleeping': {
        const breath = Math.sin(t * 1.6) * 0.045;
        base.playerRotX = -Math.PI / 2;
        base.playerPosY = -10.5;
        base.rightArmRotX = -0.08 + breath;
        base.leftArmRotX = -0.08 - breath;
        base.rightArmRotZ = -0.22;
        base.leftArmRotZ = 0.22;
        base.headRotX = 0.12 + breath;
        base.headRotY = 0.18;
        base.headRotZ = 0.2;
        break;
      }

      case 'idle':
      default: {
        if (this.greetingTimer > 0 || this.idleMicroAction === 'wave') {
          base.rightArmRotX = -2.38;
          base.rightArmRotZ = -0.22 + Math.sin(t * 6.0) * 0.3;
          base.leftArmRotZ = 0.08;
          base.headRotY = Math.sin(t * 1.5) * 0.14;
          base.headRotZ = Math.sin(t * 2.0) * 0.05;
        } else if (this.idleMicroAction === 'stretch') {
          const stretchWave = 0.5 + 0.5 * Math.sin(this.stateElapsed * 2.0 - Math.PI / 2);
          base.rightArmRotX = -2.55 * stretchWave;
          base.leftArmRotX = -2.55 * stretchWave;
          base.rightArmRotZ = -0.18;
          base.leftArmRotZ = 0.18;
          base.headRotX = -0.14 * stretchWave;
          base.playerPosY = 0.45 * stretchWave;
        } else {
          // Curious look-around
          base.rightArmRotZ = -0.07 - Math.sin(t * 1.4) * 0.04;
          base.leftArmRotZ = 0.07 + Math.sin(t * 1.4) * 0.04;
          base.headRotY = Math.sin(t * 1.35) * 0.42;
          base.headRotX = Math.sin(t * 0.9) * 0.08;
          base.headRotZ = Math.sin(t * 0.7) * 0.06;
        }
        break;
      }
    }

    return base;
  }

  tick(dt: number, player: PlayerObject, walkSpeedRatio = 1): void {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;
    this.stateElapsed += clampedDt;

    if (this.greetingTimer > 0) {
      this.greetingTimer = Math.max(0, this.greetingTimer - clampedDt);
    }
    if (this.nodTimer > 0) {
      this.nodTimer = Math.max(0, this.nodTimer - clampedDt);
    }
    if (this.speechEnergy > 0 && !this.isAudioActive) {
      this.speechEnergy = Math.max(0, this.speechEnergy - clampedDt * 5.0);
    } else if (this.speechEnergy > 0) {
      this.speechEnergy = Math.max(0.05, this.speechEnergy - clampedDt * 1.6);
    }

    const targets = this.computeTargets(walkSpeedRatio);
    const blend = this.state === 'walking' ? 14 : 11;

    this.currentYaw = damp(this.currentYaw, this.targetYaw, 10, clampedDt);
    player.rotation.y = this.currentYaw;
    player.rotation.x = damp(player.rotation.x, targets.playerRotX, blend, clampedDt);
    player.position.y = damp(player.position.y, targets.playerPosY, blend, clampedDt);

    const s = player.skin;
    s.head.rotation.x = damp(s.head.rotation.x, targets.headRotX, blend, clampedDt);
    s.head.rotation.y = damp(s.head.rotation.y, targets.headRotY, blend, clampedDt);
    s.head.rotation.z = damp(s.head.rotation.z, targets.headRotZ, blend, clampedDt);

    s.rightArm.rotation.x = damp(s.rightArm.rotation.x, targets.rightArmRotX, blend, clampedDt);
    s.rightArm.rotation.z = damp(s.rightArm.rotation.z, targets.rightArmRotZ, blend, clampedDt);
    s.leftArm.rotation.x = damp(s.leftArm.rotation.x, targets.leftArmRotX, blend, clampedDt);
    s.leftArm.rotation.z = damp(s.leftArm.rotation.z, targets.leftArmRotZ, blend, clampedDt);

    s.rightLeg.rotation.x = damp(s.rightLeg.rotation.x, targets.rightLegRotX, blend, clampedDt);
    s.leftLeg.rotation.x = damp(s.leftLeg.rotation.x, targets.leftLegRotX, blend, clampedDt);
  }
}
