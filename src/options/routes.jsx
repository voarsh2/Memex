import ImportContainer from './imports'
// import SettingsContainer from './containers/settings'
import BackupSettingsContainer from '../backup-restore/ui/backup-pane'
import Settings from './settings'
import UserScreen from 'src/authentication/components/UserScreen'
import Blocklist from './blacklist'
import React from 'react'
import DashboardResultsContainer from 'src/overview/components/DashboardResultsContainer'
import BetaFeaturesSettings from 'src/beta-features/ui/containers/beta-features-settings'
import Changelog from 'src/changelog/ui/containers/changelog'
import { ROUTE_KIND } from './route-model'

export default [
    {
        kind: ROUTE_KIND.route,
        name: 'Back to Dashboard',
        pathname: '/overview',
        component: (props) => <DashboardResultsContainer {...props} />,
        icon: 'searchIcon',
        useOwnLayout: true,
    },
    {
        kind: ROUTE_KIND.route,
        name: 'Settings',
        pathname: '/settings',
        component: Settings,
        icon: 'settings',
    },
    {
        kind: ROUTE_KIND.route,
        name: 'Import & Integrations',
        pathname: '/import',
        component: ImportContainer,
        icon: 'integrate',
    },
    {
        kind: ROUTE_KIND.route,
        name: 'Backup',
        pathname: '/backup',
        component: BackupSettingsContainer,
        icon: 'folder',
    },
    {
        kind: ROUTE_KIND.route,
        name: 'Blocklist',
        pathname: '/blocklist',
        component: Blocklist,
        icon: 'block',
    },
    {
        kind: ROUTE_KIND.separator,
        name: null,
        icon: null,
    },
    {
        kind: ROUTE_KIND.route,
        name: 'My Account',
        pathname: '/account',
        component: UserScreen,
        icon: 'personFine',
    },

    {
        kind: ROUTE_KIND.route,
        name: 'Beta Features',
        pathname: '/betaFeatures',
        component: BetaFeaturesSettings,
        icon: 'stars',
    },
    {
        kind: ROUTE_KIND.route,
        name: 'Feedback',
        pathname: '/feedback',
        component: (props) => <Changelog mode="feedback" {...props} />,
        icon: 'sadFace',
    },
    {
        kind: ROUTE_KIND.route,
        name: 'Changelog/Roadmap',
        pathname: '/changelog',
        component: (props) => <Changelog mode="changelog" {...props} />,
        icon: 'clock',
    },

    {
        kind: ROUTE_KIND.route,
        name: 'User Account',
        pathname: '/account',
        icon: 'settings',
        component: UserScreen,
        hideFromSidebar: true,
    },
]
