import React, { PureComponent } from 'react'
import styled from 'styled-components'

import { SearchType } from './types'
import { PrimaryAction } from './PrimaryAction'
import { ViewportBreakpoint } from '../styles/types'
import Icon from './icon'

export interface Props {
    onNotesSearchSwitch?: React.MouseEventHandler<HTMLButtonElement>
    onPagesSearchSwitch: React.MouseEventHandler<HTMLButtonElement>
    onVideosSearchSwitch: React.MouseEventHandler<HTMLButtonElement>
    onTwitterSearchSwitch: React.MouseEventHandler<HTMLButtonElement>
    onPDFSearchSwitch: React.MouseEventHandler<HTMLButtonElement>
    onEventSearchSwitch: React.MouseEventHandler<HTMLButtonElement>
    searchType: SearchType
    toExclude?: string[]
    viewportWidth?: ViewportBreakpoint
}

export default class SearchTypeSwitch extends PureComponent<Props> {
    render() {
        return (
            <OverallContainer id="SearchTypeSwitchContainer">
                <SearchTypeSwitchContainer>
                    <PrimaryAction
                        icon={'heartEmpty'}
                        type={'tertiary'}
                        label={'All'}
                        onClick={this.props.onPagesSearchSwitch}
                        active={this.props.searchType === 'pages'}
                        size={
                            this.props.viewportWidth === 'mobile'
                                ? 'small'
                                : 'medium'
                        }
                    />
                    {this.props.toExclude &&
                    this.props.toExclude.includes('notes') ? null : (
                        <PrimaryAction
                            icon={'highlight'}
                            type={'tertiary'}
                            label={'Highlights'}
                            onClick={this.props.onNotesSearchSwitch}
                            active={this.props.searchType === 'notes'}
                            size={
                                this.props.viewportWidth === 'mobile'
                                    ? 'small'
                                    : 'medium'
                            }
                        />
                    )}
                    <PrimaryAction
                        icon={'play'}
                        type={'tertiary'}
                        label={'Videos'}
                        onClick={this.props.onVideosSearchSwitch}
                        active={this.props.searchType === 'videos'}
                        size={
                            this.props.viewportWidth === 'mobile'
                                ? 'small'
                                : 'medium'
                        }
                    />
                    <PrimaryAction
                        icon={'twitter'}
                        type={'tertiary'}
                        label={'Tweets'}
                        onClick={this.props.onTwitterSearchSwitch}
                        active={this.props.searchType === 'twitter'}
                        size={
                            this.props.viewportWidth === 'mobile'
                                ? 'small'
                                : 'medium'
                        }
                    />
                    <PrimaryAction
                        icon={'filePDF'}
                        type={'tertiary'}
                        label={'PDFs'}
                        onClick={this.props.onPDFSearchSwitch}
                        active={this.props.searchType === 'pdf'}
                        size={
                            this.props.viewportWidth === 'mobile'
                                ? 'small'
                                : 'medium'
                        }
                    />
                    <PrimaryAction
                        icon={'calendar'}
                        type={'tertiary'}
                        label={'Events'}
                        onClick={this.props.onEventSearchSwitch}
                        active={this.props.searchType === 'events'}
                        size={
                            this.props.viewportWidth === 'mobile'
                                ? 'small'
                                : 'medium'
                        }
                    />
                </SearchTypeSwitchContainer>
            </OverallContainer>
        )
    }
}

const OverallContainer = styled.div`
    position: relative;
    display: flex;
    width: fill-available;
    padding: 1px 0px;

    overflow-x: auto;

    ::-webkit-scrollbar {
        background: transparent;
        width: 8px;
    }

    /* Track */
    ::-webkit-scrollbar-track {
        background: transparent;
        margin: 2px 0px 2px 0px;
        width: 8px;
        padding: 1px;
    }

    /* Handle */
    ::-webkit-scrollbar-thumb {
        background: ${(props) => props.theme.colors.greyScale2};
        border-radius: 10px;
        width: 4px;
    }

    /* Handle on hover */
    ::-webkit-scrollbar-thumb:hover {
        background: ${(props) => props.theme.colors.greyScale3};
        cursor: pointer;
    }
`

const SearchTypeSwitchContainer = styled.div`
    display: flex;
    grid-gap: 3px;
    position: relative;
    width: fill-available;
`
