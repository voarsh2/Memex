import React from 'react'
import cx from 'classnames'

import { Props as ContainerProps } from './PauseContainer'

import buttonStyles from '../../components/Button.module.css'
import styles from './PauseButton.module.css'

const getIconStyles = isPaused =>
    cx({
        [buttonStyles.customIcon]: true,
        [styles.playIcon]: isPaused,
        [styles.pauseIcon]: !isPaused,
    })

export interface Props extends Pick<
    ContainerProps,
    'togglePause' | 'isPaused'
> {
    children: React.ReactChild
}

export default function PauseButton({
    togglePause,
    isPaused,
    children,
}: Props) {
    return (
        <div onClick={togglePause} className={cx(styles.item, buttonStyles.item, buttonStyles.itemDropdown)}>
            <div
                className={cx(getIconStyles(isPaused))}
            />
            {children}
        </div>
    )
}
