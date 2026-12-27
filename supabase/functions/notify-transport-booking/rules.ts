// How many times a passenger may get the same kind of update about one booking
// in 24 hours. Route updates ("Pickup Scheduled") can change (new stop number or
// driver), so they are allowed a few times; every other status is sent once.
export const ROUTE_NOTICE_DAILY_LIMIT = 3;

export function passengerNoticeLimitReached(status: string | undefined, alreadySent: number): boolean {
  const limit = status === "Pickup Scheduled" ? ROUTE_NOTICE_DAILY_LIMIT : 1;
  return alreadySent >= limit;
}
