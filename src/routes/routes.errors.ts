import { DomainError } from '../common/errors/domain.error';

export class CustomerProfileRequiredError extends DomainError {
  constructor() {
    super('Customer profile is required');
  }
}

export class RouteZonesNotInitializedError extends DomainError {
  constructor() {
    super('Route zones A and Outside are not initialized');
  }
}

export class RouteDistanceWaypointsRequiredError extends DomainError {
  constructor() {
    super('Route must contain at least one PICKUP and one DELIVERY waypoint');
  }
}

export class DraftRouteNotFoundError extends DomainError {
  constructor(routeId: number) {
    super(`Draft route not found: ${routeId}`);
  }
}

export class DraftRouteAlreadyPublishedError extends DomainError {
  constructor(routeId: number) {
    super(`Route is already published: ${routeId}`);
  }
}

export class DraftRouteHasCourierError extends DomainError {
  constructor(routeId: number) {
    super(`Cannot edit route ${routeId}: courier already assigned`);
  }
}

export class DraftRouteCompletedError extends DomainError {
  constructor(routeId: number) {
    super(`Cannot edit completed route: ${routeId}`);
  }
}

export class DraftCannotDeleteVisitedWaypointError extends DomainError {
  constructor(routeId: number, waypointId: number) {
    super(
      `Cannot delete visited waypoint ${waypointId} on route: ${routeId}`,
    );
  }
}

export class DraftRouteNotPublishedError extends DomainError {
  constructor(routeId: number) {
    super(`Route is not published: ${routeId}`);
  }
}

export class DraftPickupRequiredError extends DomainError {
  constructor(routeId: number) {
    super(`Pickup waypoint is required before adding deliveries: ${routeId}`);
  }
}

export class DraftPickupAlreadyExistsError extends DomainError {
  constructor(routeId: number) {
    super(`Draft route already has a PICKUP waypoint: ${routeId}`);
  }
}

export class DraftNotReadyToPublishError extends DomainError {
  constructor(routeId: number) {
    super(
      `Draft route is not ready to publish (need PICKUP and at least one DELIVERY): ${routeId}`,
    );
  }
}

export class DraftWaypointNotFoundError extends DomainError {
  constructor(routeId: number, waypointId: number) {
    super(`Waypoint ${waypointId} not found on draft route: ${routeId}`);
  }
}

export class DraftCannotDeleteLastPickupError extends DomainError {
  constructor(routeId: number) {
    super(
      `Cannot delete the last PICKUP while DELIVERY waypoints exist on draft: ${routeId}`,
    );
  }
}

export class DraftNothingToUndoError extends DomainError {
  constructor(routeId: number) {
    super(`No DELIVERY waypoint to undo on draft route: ${routeId}`);
  }
}

export class DraftDeliveryWaypointRequiredError extends DomainError {
  constructor(routeId: number, waypointId: number) {
    super(
      `Waypoint ${waypointId} on draft ${routeId} is not a DELIVERY waypoint`,
    );
  }
}

export class RouteNotFoundError extends DomainError {
  constructor(routeId: number) {
    super(`Route not found: ${routeId}`);
  }
}

export class RouteMustBePublishedError extends DomainError {
  constructor(routeId: number) {
    super(`Route must be published: ${routeId}`);
  }
}

export class RouteAlreadyAssignedError extends DomainError {
  constructor(routeId: number, courierId: number) {
    super(`Route ${routeId} is already assigned to courier ${courierId}`);
  }
}

export class RouteCourierNotFoundError extends DomainError {
  constructor(courierId: number) {
    super(`Courier not found: ${courierId}`);
  }
}

export class RouteCustomerNotFoundError extends DomainError {
  constructor(customerId: number) {
    super(`Customer not found: ${customerId}`);
  }
}

export class CourierProfileRequiredError extends DomainError {
  constructor() {
    super('Courier profile is required');
  }
}

export class RouteWaypointNotFoundError extends DomainError {
  constructor(routeId: number, waypointId: number) {
    super(`Waypoint ${waypointId} not found on route: ${routeId}`);
  }
}

export class RouteNotAssignedToCourierError extends DomainError {
  constructor(routeId: number) {
    super(`Route ${routeId} is not assigned to the current courier`);
  }
}

export class CourierMustBeOnlineError extends DomainError {
  constructor() {
    super('Courier must be ONLINE to perform this action');
  }
}

export class PickupRequiredBeforeArrivalError extends DomainError {
  constructor(routeId: number) {
    super(
      `All PICKUP waypoints must be visited before marking other stops on route ${routeId}`,
    );
  }
}

export class PublicWaypointLinkNotFoundError extends DomainError {
  constructor() {
    super('Public waypoint link not found or route is not published');
  }
}
