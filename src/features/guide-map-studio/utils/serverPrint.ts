// tolo-web に最後に保存した（または開いたときに確かめた）地図の指紋。イベントとスタッフごと（storageId）にこのブラウザに残し、
// 「tolo-web に保存していない変更」と「ほかで保存し直された地図」を見分けるのに使う
const serverPrintKey = (storageId: string) =>
  `guide-map-studio:server-print:${storageId}`;
export function readServerPrint(storageId: string) {
  try {
    return window.localStorage.getItem(serverPrintKey(storageId));
  } catch {
    return null;
  }
}
export function writeServerPrint(storageId: string, print: string | null) {
  try {
    if (print) window.localStorage.setItem(serverPrintKey(storageId), print);
    else window.localStorage.removeItem(serverPrintKey(storageId));
  } catch {
    // 残せなくても保存そのものは済んでいる
  }
}
