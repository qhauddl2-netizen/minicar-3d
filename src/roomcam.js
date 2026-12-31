// 방 화면의 카메라 거리: 트랙이 패널에 가리지 않는 자리에 알맞은 크기로 들어오게 한다. three.js 없이 계산만 한다.
export const ROOM_EL = 46 * Math.PI / 180;      // 내려다보는 각도
/**
 * 점들이 화면에서 차지하는 크기가 (w, h) 안에 들어오는 가장 가까운 거리
 * pts: 보는 점을 원점으로 한 [x, y, z] 목록 · dir: 보는 점에서 카메라로 가는 단위 벡터 · tanY: tan(세로 시야각 / 2) · aspect: 화면 비율
 * w, h: 화면 가운데에서 한쪽으로 쓸 수 있는 폭 (1 이면 화면 끝까지)
 */
export function fitDistance(pts, dir, tanY, aspect, w, h) {
  const [dx, dy, dz] = dir, hl = Math.hypot(dx, dz) || 1e-6, rx = dz / hl, rz = -dx / hl;      // 화면 오른쪽 (수평)
  const ux = dy * rz, uy = dz * rx - dx * rz, uz = -dy * rx;                                    // 화면 위쪽 = dir × right
  let d = 0;
  for (const [x, y, z] of pts) {
    const near = x * dx + y * dy + z * dz, sx = Math.abs(x * rx + z * rz), sy = Math.abs(x * ux + y * uy + z * uz);
    d = Math.max(d, near + sx / (tanY * aspect * w), near + sy / (tanY * h));
  }
  return d;
}
