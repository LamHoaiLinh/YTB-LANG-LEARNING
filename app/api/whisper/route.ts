import { execFile } from "node:child_process";
import { promisify } from "node:util";
let busy = false;
export async function POST(req: Request) {
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/;
  if (
    process.env.LOCAL_WHISPER !== "1" ||
    !local.test(req.headers.get("host") || "") ||
    req.headers.get("origin") !== "http://" + req.headers.get("host")
  )
    return Response.json(
      { error: "Whisper cần chạy trên localhost với LOCAL_WHISPER=1. Xem README." },
      { status: 403 },
    );
  const { id } = await req.json();
  if (typeof id !== "string" || !/^[-\w]{11}$/.test(id) || busy)
    return Response.json({ error: "Video không hợp lệ hoặc Whisper đang bận." }, { status: 400 });
  busy = true;
  try {
    const { stdout } = await promisify(execFile)(
      process.env.PYTHON_BIN || "python",
      ["scripts/transcribe.py", id],
      { timeout: 3600000, maxBuffer: 16000000 },
    );
    return Response.json(JSON.parse(stdout));
  } catch {
    return Response.json(
      { error: "Không tạo được phụ đề. Kiểm tra Python, mô hình và quyền truy cập video." },
      { status: 502 },
    );
  } finally {
    busy = false;
  }
}
