/**
 * 管理ページ配下のパス。
 * テナントは Host で解決され `/tenant/*` は proxy で遮断されるため、
 * ブラウザ上のパス（テナントを含まない形）を組み立てる。
 */

export const eventListPath = "/management";
export const tenantDevicesPath = "/management/devices";
export const tenantMembersPath = "/management/members";

export function managementPath(eventId: string): string {
  return `/event/${eventId}/management`;
}

export function eventSettingsPath(eventId: string): string {
  return `${managementPath(eventId)}/settings`;
}

export function eventMembersPath(eventId: string): string {
  return `${managementPath(eventId)}/members`;
}

export function eventGraphPath(eventId: string): string {
  return `${managementPath(eventId)}/graph`;
}

export function qrLocationsPath(eventId: string): string {
  return `${managementPath(eventId)}/qr-locations`;
}

/** グラフの編集ページ */
export function graphEditPath(eventId: string): string {
  return `${managementPath(eventId)}/graph/edit`;
}

export function flowConsolePath(eventId: string): string {
  return `${managementPath(eventId)}/console`;
}

export function guestPageEditPath(eventId: string): string {
  return `${managementPath(eventId)}/guest-page/edit`;
}
