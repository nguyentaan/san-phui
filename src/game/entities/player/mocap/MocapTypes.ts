// Derived mocap clip data contract. Raw FBX stays outside the repository; the retarget tool
// (mocap-retarget.mjs) writes one generated TS data module per clip under ./clips.
// All clips play at 1x real-time: `duration` is the source clip duration in seconds.

/** Target joints of the semi-chibi rig driven by mocap (parent-before-child order). */
export const MOCAP_JOINTS = [
  'Hips', 'Spine', 'Head',
  'LeftArm', 'LeftForearm', 'RightArm', 'RightForearm',
  'LeftThigh', 'LeftShin', 'RightThigh', 'RightShin',
] as const

export type MocapJoint = typeof MOCAP_JOINTS[number]

export type MocapClipRole = 'field' | 'goalkeeper'

export type MocapClipId =
  | 'Dribble_01'
  | 'Side_Foot_Kick'
  | 'Power_Kick'
  | 'Power_Kick_Shot'
  | 'Side_Foot_Pass'
  | 'First_Touch'
  | 'Live_Dribble'
  | 'Goalkeeper_Save_01'
  | 'Goalkeeper_Save_02'
  | 'Goalkeeper_Save_03'

export type MocapClipPurpose = 'dribble' | 'pass' | 'shot' | 'keeper-save'

/** Rig preset the preview instantiates for the clip (existing semi-chibi rig, no appearance changes). */
export interface MocapRigPreset {
  team: 'home' | 'goalkeeper'
  number: number
}

export interface MocapClipData {
  format: 'san-phui-mocap-retarget@1'
  id: MocapClipId
  label: string
  purpose: MocapClipPurpose
  role: MocapClipRole
  rig: MocapRigPreset
  /** Source FBX basename (raw file is not committed). */
  source: string
  sourceUnit: 'cm'
  /** Sample rate of the derived data. Playback speed stays 1x regardless of this rate. */
  fps: number
  /** Real-time playback rate contract: always 1x. */
  playbackSpeed: 1
  /** Source clip segment start in seconds (one bind/T-pose lead-in frame is trimmed at 1x speed, or a derived segment starts here). */
  sourceStart: number
  /** Segment end in source seconds for a derived sub-clip (omitted for full clips). */
  sourceEnd?: number
  /** Audited source-relative ball contact, when the segment is wired to a gameplay strike. */
  contactTime?: number
  /** Full source FBX clip duration in seconds. */
  sourceDuration: number
  /** Derived clip duration in seconds; equals (sourceEnd ?? sourceDuration) - sourceStart at 1x speed (trim only, no time scaling). */
  duration: number
  /** Inclusive endpoint sample count; `(frameCount - 1) / fps` approximates `duration`. */
  frameCount: number
  heightScale: number
  targetRig: string
  mapping: Record<MocapJoint, string>
  /** Sample times in seconds (monotonic, 0 .. duration). */
  times: number[]
  /** Local quaternion samples per target joint, 4 values per frame (x, y, z, w), unit length. */
  tracks: Record<MocapJoint, number[]>
  /** Vertical Hips height samples in metres; horizontal root translation is stripped. */
  hipsY: number[]
  rootMotion: string
}
