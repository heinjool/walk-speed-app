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
  // 브라우저 및 Vercel 캐시 방지 -> 새로고침 시 항상 최신 데이터 조회
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");

  try {
    const key = String(process.env.SEOUL_SUBWAY_KEY || "").trim();
    if (!key) {
      return res.status(500).json({ error: "SEOUL_SUBWAY_KEY가 설정되지 않았습니다." });
    }

    const station = cleanStationName(req.query.station);
    if (!station) {
      return res.status(400).json({ error: "역 이름을 입력해 주세요." });
    }

    const url =
      `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}` +
      `/json/realtimeStationArrival/0/20/${encodeURIComponent(station)}`;

    const apiRes = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const rawText = await apiRes.text();

    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        error: "서울시 API 응답이 JSON이 아닙니다.",
        status: apiRes.status,
        preview: rawText.slice(0, 300),
      });
    }

    const list = data.realtimeArrivalList;
    if (!Array.isArray(list) || list.length === 0) {
      return res.status(200).json({
        station,
        trains: [],
        message: data.message || data.RESULT?.MESSAGE || "도착 예정 열차 정보가 없어요.",
      });
    }

    const trains = list
      .map((t) => {
        let sec = Number(t.barvlDt);
        // 9999초(166분 39초) 같은 비정상/임시 값은 무시하고 arvlMsg2에서 다시 추출
        if (!Number.isFinite(sec) || sec <= 0 || sec >= 3600) {
          const msg = String(t.arvlMsg2 || "");
          const m = msg.match(/(\d+)\s*분/);
          const s = msg.match(/(\d+)\s*초/);
          if (m || s) sec = (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0);
          else sec = 0;
        }
        return {
          line: LINE_MAP[t.subwayId] || "전철",
          trainLineNm: t.trainLineNm || "",
          updnLine: t.updnLine || "",
          arvlMsg2: t.arvlMsg2 || "",
          barvlDt: sec,
          recptnDt: t.recptnDt || "",
        };
      })
      .filter((t) => t.barvlDt > 0 && t.barvlDt < 3600)
      .sort((a, b) => a.barvlDt - b.barvlDt)
      .slice(0, 6);

    return res.status(200).json({ station, trains });
  } catch (err) {
    return res.status(500).json({
      error: "서버 내부 오류",
      detail: err?.message || String(err),
    });
  }
}
