import { UITaskState } from '../../../main-ui/types'
import { UIEvent, UISignal } from '../../../main-ui/classes/logic'
import { PremiumPlans } from '../../../subscriptions/availablePowerups'

export interface PromptTemplatesDependencies {
    powerUpType: PowerUpModalVersion
    limitReachedNotif: PowerUpModalVersion
    createCheckOutLink: (
        billingPeriod: 'monthly' | 'yearly',
        selectedPremiumPlans: PremiumPlans[],
        doNotOpen: boolean,
    ) => Promise<'error' | 'success'>
    componentVariant: 'Modal' | 'PricingList'
    getRootElement: () => HTMLElement
    closeComponent?: () => void
}

export interface PromptTemplatesState {
    billingPeriod: 'monthly' | 'yearly'
    checkoutLoading: UITaskState
    componentVariant: 'Modal' | 'PricingList'
    powerUpType: PowerUpModalVersion
    activatedPowerUps?: PremiumPlans[]
    authLoadState: UITaskState
    userEmail?: string
}

export type PromptTemplatesEvent = UIEvent<{
    changeModalType: PowerUpModalVersion
    processCheckoutOpen: PremiumPlans
    toggleBillingPeriod: 'monthly' | 'yearly'
}>

export type PowerUpModalVersion = 'Bookmarks' | 'AI'

export type PromptTemplatesSignal = UISignal<{ type: 'nothing-yet' }>
