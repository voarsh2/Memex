import React, { PureComponent } from 'react'
import cx from 'classnames'
import { TooltipBox } from '@worldbrain/memex-common/ts/common-ui/components/tooltip-box'
import styles from './search-filters.module.css'

interface Props {
    tagFilter: React.ReactNode
    hashtagsFilter: React.ReactNode
    dateFilter: React.ReactNode
    domainFilter: React.ReactNode
    userFilter: React.ReactNode
    contentFilter: React.ReactNode
    bookmarkFilter: React.ReactNode
    toggleFilterBar: () => void
    getRootElement: () => HTMLElement
}

interface State {}

class SearchFilters extends PureComponent<Props, State> {
    render() {
        return (
            <div className={styles.filterBar}>
                <div className={styles.innerContainer}>
                    <div className={styles.filters}>
                        {this.props.bookmarkFilter}
                        {this.props.dateFilter}
                        {this.props.tagFilter}
                        {this.props.domainFilter}
                        {this.props.hashtagsFilter}
                        {this.props.contentFilter}
                    </div>
                    <TooltipBox
                        tooltipText="Close Filter Bar"
                        placement="bottom"
                        getPortalRoot={this.props.getRootElement}
                    >
                        <div
                            className={cx(styles.button, styles.arrow)}
                            onClick={() => this.props.toggleFilterBar()}
                        />
                    </TooltipBox>
                </div>
            </div>
        )
    }
}

export default SearchFilters
