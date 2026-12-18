// AI clip engine hook: Zhipu CogVideoX-Flash (free API, key from https://open.bigmodel.cn or https://z.ai).
//
// STATUS IN v1.1.0: still NOT IMPLEMENTED (stub). The Faheem AI Dashboard Video Studio this app was extracted from has
// no CogVideoX code, so nothing was reused and nothing is faked here. The Settings toggle is shown disabled and
// the renderer always uses local Ken Burns motion.
//
// TODO (later):
//   1. POST https://open.bigmodel.cn/api/paas/v4/videos/generations
//        headers: Authorization: Bearer <zhipuKey>
//        body:    { model: "cogvideox-flash", prompt, image_url (optional, base64 data URL of the scene image) }
//      -> returns { id } (async task)
//   2. Poll GET https://open.bigmodel.cn/api/paas/v4/async-result/<id> until task_status == "SUCCESS"
//      -> video_result[0].url ; download the MP4.
//   3. Feed the clip into render.js as a "clip" scene (scale/crop to frame, hold last frame if short).
//   4. On any error or quota limit, fall back to local motion and add a note. Verify the current free limits and
//      the exact model name on the Zhipu docs before shipping; they change.
export const COGVIDEOX_AVAILABLE = false;

export async function cogvideoxClip() {
  throw Object.assign(new Error("CogVideoX AI clips are not available yet (needs a GPU or online quota). Local motion is used."), { code: "not-implemented" });
}
