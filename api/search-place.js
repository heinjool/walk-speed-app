export default async function handler(req, res) {
  const q = String(req.query.q || "").trim();
  if (q.length < 1) {
    return res.status(400).json({ error: "검색어를 입력해 주세요." });
  }

  const url =
    `https://apis.openapi.sk.com/tmap/pois?version=1` +
    `&searchKeyword=${encodeURIComponent(q)}` +
    `&searchType=all&page=1&count=8&resCoordType=WGS84GEO&reqCoordType=WGS84GEO`;

  const tmapRes = await fetch(url, {
    headers: {
      accept: "application/json",
      appKey: process.env.TMAP_APP_KEY,
    },
  });

  if (!tmapRes.ok) {
    return res.status(tmapRes.status).json({ error: "장소 검색 실패" });
  }

  const data = await tmapRes.json();
  const list = data.searchPoiInfo?.pois?.poi ?? [];

  const places = list
    .map((p) => {
      const lat = parseFloat(p.frontLat || p.noorLat);
      const lng = parseFloat(p.frontLon || p.noorLon);
      const addr =
        p.newAddressList?.newAddress?.[0]?.fullAddressRoad ||
        [p.upperAddrName, p.middleAddrName, p.lowerAddrName, p.detailAddrname]
          .filter(Boolean)
          .join(" ")
          .trim();
      return { name: p.name, address: addr || "주소 정보 없음", lat, lng };
    })
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

  return res.status(200).json({ places });
}
