// Lip-sync engine hook (experimental, needs a GPU).
//
// STATUS IN v1.1.0: NOT IMPLEMENTED (honest stub). This laptop has no graphics card; the open lip-sync models
// need one. The Settings switch is shown but disabled.
// Recommended for a GPU machine: MuseTalk (code MIT, https://github.com/TMElyralab/MuseTalk; check the licenses of
// the model weights and face-detection parts it downloads before commercial use).
// NOT used: Wav2Lip (its license does not allow commercial use).
export const LIPSYNC_AVAILABLE = false;
export async function lipsync() {
  throw Object.assign(new Error("Lip-sync is not available in v1.1.0 (needs a GPU; see README)."), { code: "not-implemented" });
}
