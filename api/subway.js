export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  try {
    const key = (process.env.SEOUL_SUBWAY_KEY || '').trim();
    if (!key) {
      return res.status(500).json({
        station: '',
        trains: [],
        message: 'SEOUL_SUBWAY_KEY 환경변수가 설정되지 않았어요.'
      });
    }

    const rawStation = String(req.query.station || '');
    const cleanStation = rawStation
      .replace(/\s*\d+번\s*출구.*$/, '')
      .replace(/역\s*$/, '')
      .trim();

    if (!cleanStation) {
      return res.status(400).json({
        station: '',
        trains: [],
        message: '역 이름이 비어 있어요.'
      });
    }

    const url = `http://swopenapi.seoul.go.kr/api/subway/${encodeURIComponent(key)}/json/realtimeStationArrival/0/20/${encodeURIComponent(cleanStation)}`;
    const apiRes = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });

    const rawText = await apiRes.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        station: cleanStation,
        trains: [],
        message: '서울시 지하철 API 응답을 읽지 못했어요.'
      });
    }

    const list = Array.isArray(data.realtimeArrivalList) ? data.realtimeArrivalList : [];
    if (list.length === 0) {
      const apiMsg = data.message || data.RESULT?.MESSAGE || '';
      return res.status(200).json({
        station: cleanStation,
        updatedAt: '',
        trains: [],
        message: apiMsg || '현재 도착 예정 열차 정보가 없어요.'
      });
    }

    const trains = list.map((t) => {
      const msg2 = String(t.arvlMsg2 || '').trim();
      const rawSec = Number(t.barvlDt);
      let arrivalSec = null;
      let isEstimated = false;

      if (Number.isFinite(rawSec) && rawSec > 0 && rawSec < 3600) {
        arrivalSec = rawSec;
      } else {
        const minMatch = msg2.match(/(\d+)\s*분/);
        const secMatch = msg2.match(/(\d+)\s*초/);
        if (minMatch || secMatch) {
          arrivalSec = (minMatch ? Number(minMatch[1]) * 60 : 0) + (secMatch ? Number(secMatch[1]) : 0);
        } else {
          const nthMatch = msg2.match(/\[?(\d+)\]?\s*번째\s*전역/);
          if (nthMatch) {
            arrivalSec = Number(nthMatch[1]) * 120; // 정거장당 약 2분 추정
            isEstimated = true;
          } else if (/전역\s*출발/.test(msg2)) {
            arrivalSec = 90;
            isEstimated = true;
          } else if (/전역\s*(도착|진입)/.test(msg2)) {
            arrivalSec = 120;
            isEstimated = true;
          } else if ((/당역/.test(msg2) || msg2.includes(cleanStation)) && /(진입|도착)/.test(msg2)) {
            arrivalSec = 20;
            isEstimated = true;
          }
        }
      }

      return {
        subwayId: t.subwayId || '',
        trainLineNm: t.trainLineNm || '',
        updnLine: t.updnLine || '',
        btrainSttus: t.btrainSttus || '',
        arvlMsg2: msg2,
        arvlMsg3: t.arvlMsg3 || '',
        barvlDt: arrivalSec !== null ? arrivalSec : null,
        arrivalSec,
        isEstimated,
        recptnDt: t.recptnDt || ''
      };
    });

    trains.sort((a, b) => {
      if (a.arrivalSec !== null && b.arrivalSec !== null) return a.arrivalSec - b.arrivalSec;
      if (a.arrivalSec !== null) return -1;
      if (b.arrivalSec !== null) return 1;
      return 0;
    });

    return res.status(200).json({
      station: cleanStation,
      updatedAt: list[0]?.recptnDt || '',
      trains
    });
  } catch (err) {
    return res.status(500).json({
      station: '',
      trains: [],
      message: '지하철 정보를 불러오는 중 오류가 발생했어요.'
    });
  }
}
