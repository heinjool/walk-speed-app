export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  try {
    const appKey = (process.env.TMAP_APP_KEY || '').trim();
    if (!appKey) {
      return res.status(500).json({ places: [], message: 'TMAP_APP_KEY 환경변수가 없어요.' });
    }

    const keyword = String(req.query.q || req.query.keyword || '').trim();
    if (keyword.length < 2) {
      return res.status(200).json({ places: [] });
    }

    const url =
      `https://apis.openapi.sk.com/tmap/pois?version=1` +
      `&searchKeyword=${encodeURIComponent(keyword)}` +
      `&searchType=all&page=1&count=8` +
      `&resCoordType=WGS84GEO&reqCoordType=WGS84GEO`;

    const apiRes = await fetch(url, {
      headers: { appKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000)
    });

    const text = await apiRes.text();
    if (!text) {
      return res.status(200).json({ places: [] });
    }

    const data = JSON.parse(text);
    const poiList = data?.searchPoiInfo?.pois?.poi || [];

    const places = poiList
      .map((p) => {
        const lat = Number(p.frontLat || p.noorLat);
        const lng = Number(p.frontLon || p.noorLon);
        const roadAddr = p.newAddressList?.newAddress?.[0]?.fullAddressRoad;
        const jibunAddr = [p.upperAddrName, p.middleAddrName, p.lowerAddrName, p.detailAddrname]
          .filter(Boolean)
          .join(' ');
        return {
          name: p.name || '',
          lat,
          lng,
          address: roadAddr || jibunAddr || ''
        };
      })
      .filter((p) => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lng));

    return res.status(200).json({ places });
  } catch {
    return res.status(500).json({ places: [], message: '장소 검색 중 오류가 발생했어요.' });
  }
}
