export const ROUTE_KIND = {
    route: 'route',
    separator: 'separator',
}

export function isRouteDefinition(route) {
    return (
        route != null &&
        route.kind === ROUTE_KIND.route &&
        typeof route.pathname === 'string' &&
        // connect(), memo() and lazy() components are objects, not functions
        (typeof route.component === 'function' ||
            typeof route.component?.$$typeof === 'symbol')
    )
}
