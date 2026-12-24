import React from 'react'
import styled, { css } from 'styled-components'
import { ViewportBreakpoint } from '../styles/types'

interface VideoFrameWrapperProps {
    src: string
    videoSizeFull: boolean
}

export const VideoFrame: React.FC<VideoFrameWrapperProps> = ({
    src,
    videoSizeFull,
}) => {
    const aspectRatio = videoSizeFull ? '56.25%' : '100%'
    return (
        <VideoFrameWrapper videoSizeFull={videoSizeFull} src={src}>
            <YoutubeIframe allowFullScreen src={src} />
        </VideoFrameWrapper>
    )
}

const VideoFrameWrapper = styled.div<
    VideoFrameWrapperProps & { viewportBreakPoint?: string }
>`
    border-radius: 5px;
    position: relative;
    margin: 10px 10px 10px 30px;
    width: 40%;
    min-height: 150px;
    display: block;
    border: none;
    border-radius: 8px;
    overflow: hidden;
    background: ${(props) => props.theme.colors.greyScale2};

    ${(props) =>
        props.viewportBreakPoint === 'mobile' &&
        css`
            height: 180px;
            width: fill-available;
            margin: 10px 10px 10px 10px;
        `}
    ${(props) =>
        props.videoSizeFull &&
        css`
            padding-bottom: 56.25%;
            width: fill-available;
            height: 0px;
            margin: 0 0 15px 0;
            min-height: unset;
            border-radius: 10px;

            & iframe {
                position: absolute;
                top: 0px;
                width: 100%;
                height: 100%;
                border-radius: 11px 11px 0 0;
            }
        `};
`

const YoutubeIframe = styled.iframe<{}>`
    border-radius: 8px;
    min-height: 150px;
    width: fill-available;
    border: none;
    border-radius: 8px;
    background: ${(props) => props.theme.colors.greyScale2};
`
