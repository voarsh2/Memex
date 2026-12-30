import React, { PureComponent } from 'react'
import styled from 'styled-components'

import * as icons from 'src/common-ui/components/design-library/icons'
import Icon from '@worldbrain/memex-common/ts/common-ui/components/icon'
import { PopoutBox } from '@worldbrain/memex-common/ts/common-ui/components/popout-box'

export interface Props {
    bestMatchFirst: boolean
    deviceOnly: boolean
    onChange(options: { bestMatchFirst?: boolean; deviceOnly?: boolean }): void
    getRootElement: () => HTMLElement
}

/** How a search for words is done, for when newest first does not find it */
export default class SearchOptions extends PureComponent<
    Props,
    { isOpen: boolean }
> {
    state = { isOpen: false }
    private button = React.createRef<HTMLButtonElement>()

    private close = () => this.setState({ isOpen: false })

    private renderChoice(
        label: string,
        hint: string,
        checked: boolean,
        onSelect: () => void,
        type: 'radio' | 'checkbox' = 'radio',
    ) {
        return (
            <Choice>
                <input
                    type={type}
                    name={type === 'radio' ? 'search-result-order' : undefined}
                    checked={checked}
                    onChange={onSelect}
                />
                <span>
                    {label}
                    <Hint>{hint}</Hint>
                </span>
            </Choice>
        )
    }

    render() {
        const { bestMatchFirst, deviceOnly, onChange } = this.props
        return (
            <>
                <Trigger
                    ref={this.button}
                    type="button"
                    aria-label="Search settings"
                    aria-haspopup="dialog"
                    aria-expanded={this.state.isOpen}
                    onClick={() =>
                        this.setState({ isOpen: !this.state.isOpen })
                    }
                >
                    <Icon
                        filePath={icons.settings}
                        heightAndWidth="22px"
                        padding="6px"
                    />
                </Trigger>
                {this.state.isOpen && (
                    <PopoutBox
                        targetElementRef={this.button.current}
                        placement="bottom-end"
                        closeComponent={this.close}
                        getPortalRoot={this.props.getRootElement}
                    >
                        <Menu>
                            <Heading>Order of results</Heading>
                            {this.renderChoice(
                                'Newest first',
                                'By when you last visited or saved',
                                !bestMatchFirst,
                                () => onChange({ bestMatchFirst: false }),
                            )}
                            {this.renderChoice(
                                'Most relevant first',
                                'The whole phrase, titles, your notes and highlights, address, then how often the text says it',
                                bestMatchFirst,
                                () => onChange({ bestMatchFirst: true }),
                            )}
                            <Heading>Where to look</Heading>
                            {this.renderChoice(
                                'Also search my server',
                                'Typos, other word forms and, if set up, meaning',
                                !deviceOnly,
                                () => onChange({ deviceOnly: !deviceOnly }),
                                'checkbox',
                            )}
                        </Menu>
                    </PopoutBox>
                )}
            </>
        )
    }
}

const Menu = styled.div`
    display: flex;
    flex-direction: column;
    width: 300px;
    padding: 15px;
    gap: 10px;
    font-size: 14px;
    color: ${(props) => props.theme.colors.white};
`
const Trigger = styled.button`
    display: flex;
    align-items: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;

    &:focus-visible {
        outline: 2px solid ${(props) => props.theme.colors.prime1};
        outline-offset: 2px;
    }
`
const Heading = styled.div`
    font-weight: bold;
`
const Choice = styled.label`
    display: flex;
    gap: 10px;
    align-items: flex-start;
    cursor: pointer;
`
const Hint = styled.div`
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 12px;
`
