import { memo } from 'react'
import { isRouteDefinition, ROUTE_KIND } from './route-model'

describe('options route model', () => {
    it('excludes separators and incomplete entries from route operations', () => {
        const component = () => null

        expect(
            isRouteDefinition({
                kind: ROUTE_KIND.route,
                pathname: '/settings',
                component,
            }),
        ).toBe(true)
        expect(
            isRouteDefinition({
                kind: ROUTE_KIND.separator,
                name: null,
            }),
        ).toBe(false)
        expect(
            isRouteDefinition({
                kind: ROUTE_KIND.route,
                pathname: '/incomplete',
            }),
        ).toBe(false)
    })

    it('keeps routes whose component is wrapped by memo or connect', () => {
        expect(
            isRouteDefinition({
                kind: ROUTE_KIND.route,
                pathname: '/import',
                component: memo(() => null),
            }),
        ).toBe(true)
    })
})
