/**
 * How far a scene moves with each frame. One long frame, such as a pause while something loads, does not make it jump ahead.
 * Where every frame is long, because the computer has no graphics card to speak of, it keeps real time instead of playing slowly.
 */
export function steady() {
  let usual = 16
  return (gap: number) => { const most = Math.max(34, Math.min(2000, usual * 1.3)); usual += (Math.min(Math.max(gap, 0), 2000) - usual) * 0.2; return Math.min(gap, most) / 1000 }
}
