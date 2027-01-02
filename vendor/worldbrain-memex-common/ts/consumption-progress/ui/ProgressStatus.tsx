import React from 'react'
import styled from 'styled-components'
import { PrimaryAction } from '../../common-ui/components/PrimaryAction'

export interface ProgressStatusProps {
    label: string
    testId: string
    title?: string
    /** Saved continuation position, not reading coverage. */
    positionRatio?: number
    onResume?: () => void
    resumeTestId?: string
    resumeLabel?: string
}

/** Compact, theme-aware progress metadata with an optional explicit resume action. */
export function ProgressStatus({
    label,
    testId,
    title,
    positionRatio,
    onResume,
    resumeTestId,
    resumeLabel = 'Resume',
}: ProgressStatusProps) {
    const safeRatio =
        typeof positionRatio === 'number' && Number.isFinite(positionRatio)
            ? Math.max(0, Math.min(1, positionRatio))
            : undefined
    const positionPercent =
        safeRatio === undefined ? undefined : Math.round(safeRatio * 100)
    return (
        <Container data-testid={testId} title={title} role="status">
            <Header>
                <Label>{label}</Label>
                {onResume && (
                    <PrimaryAction
                        type="tertiary"
                        size="small"
                        icon="clock"
                        label={resumeLabel}
                        innerRef={(element) => {
                            if (element && resumeTestId) {
                                element.setAttribute('data-testid', resumeTestId)
                            }
                        }}
                        padding="3px 8px 3px 5px"
                        onClick={onResume}
                    />
                )}
            </Header>
            {positionPercent !== undefined && (
                <PositionTrack
                    role="progressbar"
                    aria-label="Saved position"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={positionPercent}
                    aria-valuetext={`${positionPercent}% saved position`}
                >
                    <PositionFill style={{ width: `${positionPercent}%` }} />
                </PositionTrack>
            )}
        </Container>
    )
}

const Container = styled.div`
    box-sizing: border-box;
    display: flex;
    flex: 0 0 auto;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    padding: 6px 12px;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    border-radius: 6px;
    background: ${(props) => props.theme.colors.greyScale1};
    color: ${(props) => props.theme.colors.greyScale5};
    font-size: 12px;
    line-height: 18px;
`

const Header = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 8px;
    min-width: 0;
`

const Label = styled.span`
    min-width: 0;
`

const PositionTrack = styled.div`
    width: 100%;
    height: 3px;
    overflow: hidden;
    border-radius: 3px;
    background: ${(props) => props.theme.colors.greyScale3};
`

const PositionFill = styled.div`
    height: 100%;
    border-radius: inherit;
    background: ${(props) => props.theme.colors.prime1};
    transition: width 160ms ease-out;
`
