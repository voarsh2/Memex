import styled, { css } from 'styled-components'

/** Metadata rows stay in normal flow; a hover footer must not paint over them. */
export const FooterBar = styled.div<{
    $shouldShow: boolean
    $inFocus: boolean
    $inPageMode?: boolean
    $inTitleEditMode?: boolean
    $hasSpaces: boolean
    $hasProgress: boolean
}>`
    display: ${(props) =>
        props.$shouldShow || props.$inFocus || props.$inTitleEditMode
            ? 'flex'
            : 'none'};
    bottom: 0;
    width: 100%;
    z-index: 999999;
    border-radius: 0 0 12px 12px;
    padding: 2px 0;
    position: ${(props) =>
        props.$hasSpaces || props.$hasProgress ? 'relative' : 'absolute'};
    margin-top: 0;
    background: ${(props) => props.theme.colors.black}98;
    backdrop-filter: blur(5px);

    ${(props) =>
        props.$inPageMode &&
        css`
            backdrop-filter: unset;
            background: ${(props) => props.theme.colors.black};
        `};
`
