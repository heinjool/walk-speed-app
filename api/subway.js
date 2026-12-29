const LINE_MAP = {
  "1001": "1호선",
  "1002": "2호선",
  "1003": "3호선",
  "1004": "4호선",
  "1005": "5호선",
  "1006": "6호선",
  "1007": "7호선",
  "1008": "8호선",
  "1009": "9호선",
  "1032": "GTX-A",
  "1063": "경의중앙선",
  "1065": "공항철도",
  "1067": "경춘선",
  "1075": "수인분당선",
  "1077": "신분당선",
  "1092": "우이신설선",
  "1093": "서해선",
};

function cleanStationName(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/\s*\d+번\s*출구.*$/g, "");
  s = s.replace(/\s*\(.*?\)\s*/g, "").trim();
  s = s.replace(/역$/, "").trim();
  return s;
}

export default async function handler(req, res) {
  const region = process.env.VERCEL_REGION || "unknown";
  try {
    const key = String(process.env.SEOUL_SUBWAY_KEY || "").trim();
    if (!key) {
      return res.status(500).json({ error: "SEOUL_SUBWAY_KEY가 설정되지 않았습니다.", region });
    }

    const station = cleanStationName(req.query.station);
    if (!station) {
      return res.status(400).json({ error: "역 이름을 입력해 주세요.", region });
    }

    const url =
      `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}` +
      `/json/realtimeStationArrival/0/10/${encodeURIComponent(station)}`;

    const apiRes = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(12000),
    });
    const rawText = await apiRes.text();

    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        error: "서울시 API 응답이 JSON이 아닙니다.",
        region,
        status: apiRes.status,
        preview: rawText.slice(0, 300),
      });
    }

    const list = data.realtimeArrivalList;
    if (!Array.isArray(list) || list.length === 0) {
      return res.status(200).json({
        region,
        station,
        trains: [],
        message: data.message || data.RESULT?.MESSAGE || "도착 예정 열차 정보가 없어요.",
      });
    }

    const trains = list
      .map((t) => {
        let sec = Number(t.barvlDt);
        const msg = String(t.arvlMsg2 || "");
        if (!Number.isFinite(sec) || sec <= 0) {
          const m = msg.match(/(\d+)\s*분/);
          const s = msg.match(/(\d+)\s*초/);
          if (m || s) sec = (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0);
          else if (/도착|진입/.test(msg)) sec = 30;
          else sec = 9999;
        }
        return {
          line: LINE_MAP[t.subwayId] || "전철",
          trainLineNm: t.trainLineNm || "",
          updnLine: t.updnLine || "",
          arvlMsg2: msg,
          barvlDt: sec,
        };
      })
      .sort((a, b) => a.barvlDt - b.barvlDt)
      .slice(0, 8);

    return res.status(200).json({ region, station, trains });
  } catch (err) {
    return res.status(500).json({
      error: "서버 내부 오류",
      region,
      detail: err?.message || String(err),
    });
  }
}
