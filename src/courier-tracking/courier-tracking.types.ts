/** Последняя известная позиция курьера (in-memory live-store). */
export type CourierLocationPoint = {
  courierId: number;
  latitude: number;
  longitude: number;
  heading: number;
  speed: number;
  /** Когда курьер отправил позицию с устройства. */
  sentAt: Date;
  /** Когда сервер принял позицию. */
  receivedAt: Date;
};
