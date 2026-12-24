import React, { Component } from 'react'
import Nav from './Nav'
import NavLink from './NavLink'
import styled from 'styled-components'
import { isRouteDefinition, ROUTE_KIND } from '../../route-model'

interface Props {
    currentLocation: any
    routes: any[]
}

class Navigation extends Component<Props> {
    isActive(route) {
        return this.props.currentLocation.pathname === route.pathname
    }

    renderNavLinks() {
        return this.props.routes
            .filter(
                (route) =>
                    route.kind === ROUTE_KIND.separator ||
                    (isRouteDefinition(route) && !route.hideFromSidebar),
            )
            .map((route, idx) =>
                route.kind === ROUTE_KIND.separator ? (
                    <Separator key={idx} />
                ) : (
                    <NavLink
                        key={idx}
                        isActive={this.isActive(route)}
                        {...route}
                    />
                ),
            )
    }

    render() {
        return (
            <Nav>
                <>{this.renderNavLinks()}</>
                {this.props.children}
            </Nav>
        )
    }
}

const Separator = styled.div`
    height: 50px;
    width: 100%;
    margin-bottom: 5px;
`

export default Navigation
