import type { JSX } from 'react'
import React, { useState } from 'react'
import styled, { css } from 'styled-components'
import { TooltipBox } from './tooltip-box'
import { getKeyName } from '../../utils/os-specific-key-names'

export interface KeyboardShortcutProps {
    keys?: string[]
    optional?: string
    optionalTooltipText?: string | JSX.Element
    size?: string
    getRootElement?: () => HTMLElement
}

export default function KeyboardShortcuts(props: KeyboardShortcutProps) {
    if (props.keys == null && props.optional == null) {
        return null
    }
    let keysArray = []

    const MOD_KEY = getKeyName({ key: 'mod' })

    props.keys
        ? props.keys.forEach((key) => {
              if (key === 'MOD_KEY') {
                  keysArray.push(MOD_KEY)
              } else {
                  const firstLetter = key.charAt(0).toUpperCase()
                  const restLetters = key.slice(1)
                  const newWord = firstLetter + restLetters

                  keysArray.push(newWord)
              }
          })
        : null

    return (
        <ShortcutRow>
            {props.optional ? (
                <TooltipBox
                    tooltipText={props.optionalTooltipText}
                    placement="bottom"
                    getPortalRoot={props.getRootElement}
                >
                    <ShortcutContainerInner
                        size={props.size}
                        optional={props.optional.length > 0}
                    >
                        {props.optional}
                    </ShortcutContainerInner>
                </TooltipBox>
            ) : null}
            {keysArray.length > 0
                ? keysArray.map((key) => (
                      <ShortcutContainerInner
                          key={key}
                          size={props.size}
                          optional={false}
                      >
                          {key}
                      </ShortcutContainerInner>
                  ))
                : null}
        </ShortcutRow>
    )
}

const ShortcutRow = styled.div`
    display: flex;
    grid-gap: 3px;
`

const ShortcutContainerInner = styled.div<{ optional: boolean; size: string }>`
    box-shadow: 0px 2px 4px rgba(0, 0, 0, 0.15),
        inset 0px -2px 1px rgba(255, 255, 255, 0.15);
    display: flex;
    justify-content: center;
    align-items: center;
    border-radius: 6px;
    background: ${(props) => props.theme.colors.greyScale4};
    height: fill-available;
    width: fit-content;
    min-width: 13px;
    padding: 4px 8px;
    color: ${(props) => props.theme.colors.white};
    font-size: 12px;
    cursor: default;
    font-weight: 400;
    letter-spacing: 0.8px;

    ${(props) =>
        props.optional &&
        css`
            background: ${(props) => props.theme.colors.greyScale5};
            margin-right: 8px;
        `}
    ${(props) =>
        props.size === 'small' &&
        css`
            padding: 2px 4px;
            font-size: 10px;
            margin-right: 3px;
            border-radius: 4px;
        `}
    ${(props) =>
        props.size === 'medium' &&
        css`
            padding: 2px 4px;
            font-size: 12px;
            margin-right: 3px;
            border-radius: 4px;
        `}

        ${(props) =>
            props.theme.variant === 'light' &&
            css`
                background: ${(props) => props.theme.colors.greyScale3};
                color: ${(props) => props.theme.colors.greyScale5};
            `};

`
