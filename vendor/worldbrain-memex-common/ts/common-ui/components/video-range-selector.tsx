import React from 'react'
import { PureComponent } from 'react'
import { Range } from 'react-range'
import styled from 'styled-components'

interface Props {
    onChange: (values: number[]) => void
    videoDuration: number
    calculateRangeInSeconds: (
        duration: number,
        fromPercent: number,
        toPercent: number,
    ) => { from: number; to: number }
}

interface State {
    fromSecondsPosition: number
    toSecondsPosition: number
    videoDuration: number
}

export default class VideoRangeSelector extends PureComponent<Props, State> {
    constructor(props) {
        super(props)

        this.state = {
            fromSecondsPosition: 0,
            toSecondsPosition: 100,
            videoDuration: 0,
        }
    }

    componentDidMount(): void {
        this.setState({ videoDuration: this.props.videoDuration })
    }

    render() {
        const sliderValues = [
            this.state.fromSecondsPosition,
            this.state.toSecondsPosition,
        ]

        const difference =
            this.state.toSecondsPosition - this.state.fromSecondsPosition
        let reverseDisplayOfLabel = false

        if (difference < 10) {
            reverseDisplayOfLabel = true
        }

        return (
            <Range
                step={0.1}
                min={0}
                // draggableTrack
                max={100}
                values={[
                    this.state.fromSecondsPosition,
                    this.state.toSecondsPosition,
                ]}
                onChange={(values) => {
                    this.setState({
                        fromSecondsPosition: values[0],
                        toSecondsPosition: values[1],
                    })
                    this.props.onChange(values)
                }}
                renderTrack={({ props, children }) => (
                    <div
                        {...props}
                        style={{
                            ...props.style,
                            height: '30px',
                            width: '100%',
                            borderRadius: '0 0 10px 10px',
                            fontSize: '12px',
                            color: '#A9A9B1',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            display: 'flex',
                            alignItems: 'center',
                        }}
                    >
                        {children}
                        <InfoText>Select a time frame (click or drag)</InfoText>
                    </div>
                )}
                renderThumb={({ props, index }) => {
                    const { style, onKeyDown, onKeyUp, ...divProps } = props
                    return (
                        !isNaN(this.state.videoDuration) && (
                            <div
                                {...divProps}
                                style={{
                                    ...props.style,
                                    ...style,
                                    height: '30px',
                                    outline: 'none',
                                    width: 'fit-content',
                                    borderRadius: '10px',
                                    backgroundColor: '#6AE394',
                                    display: 'flex',
                                    flexDirection: reverseDisplayOfLabel
                                        ? 'row-reverse'
                                        : 'row',
                                }}
                            >
                                <div
                                    style={{
                                        position: 'absolute',
                                        ...style,
                                        height: '30px',
                                        outline: 'none',
                                        width: 'fit-content',
                                        color: 'white',
                                        fontSize: '14px',
                                        padding: '0 5px',
                                        display: 'flex',
                                        backgroundColor: '#313239',
                                        alignItems: 'center',
                                        right: reverseDisplayOfLabel
                                            ? index === 0
                                                ? '5px'
                                                : ''
                                            : index === 1
                                            ? '5px'
                                            : '',
                                        left: reverseDisplayOfLabel
                                            ? index === 1
                                                ? '5px'
                                                : ''
                                            : index === 0
                                            ? '5px'
                                            : '',
                                        justifyContent:
                                            index === 1
                                                ? 'flex-end'
                                                : 'flex-start',
                                    }}
                                >
                                    {(() => {
                                        const calculatedSeconds = this.props.calculateRangeInSeconds(
                                            this.props.videoDuration,
                                            this.state.fromSecondsPosition,
                                            this.state.toSecondsPosition,
                                        )

                                        let totalSeconds = null
                                        if (index === 0) {
                                            totalSeconds =
                                                calculatedSeconds.from
                                        }
                                        if (index === 1) {
                                            totalSeconds = calculatedSeconds.to
                                        }
                                        if (totalSeconds === null) {
                                            return
                                        }

                                        const hours = Math.floor(
                                            totalSeconds / 3600,
                                        )
                                        const minutes = Math.floor(
                                            (totalSeconds % 3600) / 60,
                                        )
                                        const seconds = Math.floor(
                                            totalSeconds % 60,
                                        )

                                        const paddedMinutes = minutes
                                            .toString()
                                            .padStart(2, '0')
                                        const paddedSeconds = seconds
                                            .toString()
                                            .padStart(2, '0')

                                        if (hours > 0) {
                                            return `${hours}:${paddedMinutes}:${paddedSeconds}`
                                        } else {
                                            return `${paddedMinutes}:${paddedSeconds}`
                                        }
                                    })()}
                                </div>
                                <div
                                    style={{
                                        height: '20px',
                                        width: '5px',
                                        outline: 'none',
                                    }}
                                />
                            </div>
                        )
                    )
                }}
            />
        )
    }
}

const InfoText = styled.div`
    align-self: center;
    justify-self: center;
    width: 100%;
    justify-content: center;
    font-size: 14px;
`
