import type { UITaskState } from '../../../../../main-ui/types'
import type { ConsumptionFilter } from '@worldbrain/memex-common/ts/consumption-progress/filter'

/** Do not briefly expose unfiltered entries while a consumption query loads. */
export function shouldShowConsumptionResults(
    filter: ConsumptionFilter | undefined,
    resultLoadingState: UITaskState,
    progressLoadingState: UITaskState = 'success',
): boolean {
    return (
        !filter ||
        (progressLoadingState === 'success' && resultLoadingState === 'success')
    )
}

/** Keep search/filter controls available after a filtered Space has no hits. */
export function shouldShowSearchControls(
    searchControlsVisible: boolean,
    resultCount: number,
): boolean {
    return searchControlsVisible || resultCount > 0
}
