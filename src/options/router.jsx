import React from 'react'
import PropTypes from 'prop-types'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import Layout from './layout'
import { isRouteDefinition } from './route-model'

class MemexRouter extends React.Component {
    static propTypes = {
        routes: PropTypes.array.isRequired,
        routeData: PropTypes.object.isRequired,
    }

    constructor(props) {
        super(props)

        const routeDefinitions = props.routes.filter(isRouteDefinition)
        this.overviewRoutes = routeDefinitions.filter(
            (route) => route.useOwnLayout,
        )
        this.optionsRoutes = routeDefinitions.filter(
            (route) => !route.useOwnLayout,
        )
    }

    renderRoutes(routes = [], nested = false) {
        return routes
            .filter(isRouteDefinition)
            .map((route) => {
                const path = nested ? route.pathname.slice(1) : route.pathname
                return (
                    <Route
                        key={route.pathname}
                        path={path}
                        // Pages read what the route data holds, such as
                        // `services`, as props of their own
                        element={<route.component {...this.props.routeData} />}
                    />
                )
            })
    }

    render() {
        return (
            <HashRouter>
                <Routes>
                    {this.renderRoutes(this.overviewRoutes)}
                    <Route path="/" element={<Layout />}>
                        <Route
                            index
                            element={<Navigate to="/blocklist" replace />}
                        />
                        {this.renderRoutes(this.optionsRoutes, true)}
                    </Route>
                </Routes>
            </HashRouter>
        )
    }
}

export default MemexRouter
