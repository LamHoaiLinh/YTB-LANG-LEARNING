export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("list"),
    key = process.env.YOUTUBE_API_KEY;
  if (!key)
    return Response.json(
      { error: "Cần đặt YOUTUBE_API_KEY trên máy chủ để nhập playlist." },
      { status: 503 },
    );
  if (!id || !/^[-\w]{2,100}$/.test(id))
    return Response.json({ error: "Link playlist không hợp lệ" }, { status: 400 });
  const lessons: { id: string; title: string }[] = [];
  let pageToken = "";
  try {
    do {
      const r = await fetch(
        "https://www.googleapis.com/youtube/v3/playlistItems?" +
          new URLSearchParams({
            part: "snippet",
            playlistId: id,
            key,
            maxResults: "50",
            pageToken,
          }),
        { signal: AbortSignal.timeout(15000) },
      );
      if (!r.ok) throw Error();
      const data = await r.json();
      for (const { snippet: s } of data.items)
        if (s.resourceId.videoId && !["Private video", "Deleted video"].includes(s.title))
          lessons.push({ id: s.resourceId.videoId, title: s.title });
      pageToken = data.nextPageToken;
    } while (pageToken);
    if (!lessons.length) throw Error();
    return Response.json({ lessons });
  } catch {
    return Response.json(
      { error: "Không tải được danh sách. Kiểm tra quyền xem và hạn mức YouTube Data API." },
      { status: 502 },
    );
  }
}
