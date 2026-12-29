export default async function handler(req, res) {
  const { startX, startY, endX, endY, startName = "출발지", endName = "도착지" } = req.query;

  const coords = [Number(startX), Number(startY), Number(endX), Number(endY)];
  if (!coords.every(Number.isFinite)) {
    return res.status(400).json({ error: "좌표값이 올바르지 않습니다." });
  }

  const tmapRes = await fetch("https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      appKey: process.env.TMAP_APP_KEY,
    },
    body: JSON.stringify({
      startX: coords[0],
      startY: coords[1],
      endX: coords[2],
      endY: coords[3],
      startName,
      endName,
    }),
  });

  if (!tmapRes.ok) {
    return res.status(tmapRes.status).json({ error: "TMAP API 호출 실패" });
  }

  const data = await tmapRes.json();
  const features = data.features ?? [];
  const props = features[0]?.properties ?? {};

  // 211~217: TMAP 보행자 경로의 횡단보도 안내 코드
  const crosswalkCodes = new Set([211, 212, 213, 214, 215, 216, 217]);
  const crosswalks = features.filter(
    (f) => f.geometry?.type === "Point" && crosswalkCodes.has(Number(f.properties?.turnType))
  ).length;

  return res.status(200).json({
    totalDistance: props.totalDistance ?? null,
    totalTime: props.totalTime ?? null,
    crosswalks,
  });
}
