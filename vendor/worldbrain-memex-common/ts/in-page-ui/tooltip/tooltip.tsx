import type { JSX } from 'react'
import React, { RefObject, useRef } from 'react'
import styled from 'styled-components'
import Icon from '../../common-ui/components/icon'
import { TooltipBox } from '../../common-ui/components/tooltip-box'
import { PrimaryAction } from '../../common-ui/components/PrimaryAction'
import KeyboardShortcuts from '../../common-ui/components/keyboard-shortcuts'
import type { TooltipKBShortcuts } from './types'
import { RGBAobjectToString } from '../../common-ui/components/highlightColorPicker/utils'
import type { HighlightColor } from '../../common-ui/components/highlightColorPicker/types'
import { size } from 'lodash'
import { UITaskState } from '../../main-ui/types'
import LoadingIndicator from '../../common-ui/components/loading-indicator'

export interface Props {
    size?: 'small' | 'medium' | 'large'
    keyboardShortcuts?: TooltipKBShortcuts
    createAnnotation: React.MouseEventHandler
    openAIInterface?: (event) => void
    createHighlight: (
        drawRectangle: boolean,
        colorId: HighlightColor['id'],
        event: React.MouseEvent | React.KeyboardEvent,
    ) => Promise<void>
    closeTooltip: React.MouseEventHandler
    hideTooltip: () => void
    addToSpace?: React.MouseEventHandler
    context?: 'reader' | 'extension'
    windowObject?: Window
    highlightColorsSettings?: HighlightColor[]
    askAIButtonRef?: React.RefObject<HTMLDivElement>
    highlightButtonRef?: RefObject<HTMLDivElement>
    renderColorPicker?: (ref: RefObject<HTMLDivElement>) => JSX.Element
    openPDFinViewer?: (url: string) => void
    createLink: React.MouseEventHandler
    copiedToClipBoard: boolean
    getRootElement: () => HTMLElement
    setTutorialId: (id: string) => void
    renderAIArea: () => JSX.Element
    renderAnnotationEditArea: () => JSX.Element
    renderSpacesButton?: (
        size?: 'small' | 'medium' | 'large' | null,
    ) => JSX.Element
    linkCopyState?: UITaskState
    shouldShowTooltipsAbove?: boolean
    tooltipState?: string
    themeVariant?: 'light' | 'dark'
    renderColorPickerButton?: () => JSX.Element
    setRenderColorPicker?: (isShown: boolean) => void
}

export const Tooltip = ({
    size,
    keyboardShortcuts,
    createAnnotation,
    createHighlight,
    openAIInterface,
    closeTooltip,
    hideTooltip,
    addToSpace,
    context,
    windowObject,
    highlightColorsSettings,
    askAIButtonRef,
    openPDFinViewer,
    createLink,
    getRootElement,
    copiedToClipBoard,
    setTutorialId,
    renderAIArea,
    renderSpacesButton,
    renderColorPickerButton,
    renderColorPicker,
    setRenderColorPicker,
    renderAnnotationEditArea,
    linkCopyState,
    shouldShowTooltipsAbove,
    tooltipState,
    themeVariant,
    highlightButtonRef,
}: Props) => {
    return windowObject.location.href.includes('.pdf') &&
        !windowObject.location.href.includes('/pdfjs/viewer.html') ? (
        <PdfReaderButtonDiv>
            Open this PDF in the Memex Reader to annotate it
            <ButtonRowDiv>
                <PrimaryAction
                    label="Open PDF in Memex Reader"
                    icon={'filePDF'}
                    onClick={(event) => {
                        if (event.altKey) {
                            setTutorialId('annotatePDFs')
                        } else {
                            openPDFinViewer(windowObject.location.href)
                        }
                    }}
                    size="small"
                    type="forth"
                    iconColor={
                        themeVariant === 'dark' ? 'greyScale7' : 'greyScale5'
                    }
                    iconSize="18px"
                    fontSize="12px"
                    padding="0px 8px 0 4px"
                />
                <ButtonDiv fullWidth onClick={closeTooltip}>
                    <TooltipBox
                        tooltipText={
                            <AnnotationTooltipText>
                                <TopSection>
                                    <strong>Hide Tooltip</strong>
                                </TopSection>
                                {context === 'extension' && (
                                    <SubSection>
                                        +{' '}
                                        <KeyboardShortcuts
                                            size="small"
                                            optional={'shift'}
                                            getRootElement={getRootElement}
                                        />{' '}
                                        -click to disable
                                    </SubSection>
                                )}
                            </AnnotationTooltipText>
                        }
                        placement={shouldShowTooltipsAbove ? 'top' : 'bottom'}
                        getPortalRoot={getRootElement}
                        width="100%"
                    >
                        <Icon
                            filePath={'removeX'}
                            heightAndWidth="16px"
                            onClick={closeTooltip}
                            color={
                                themeVariant === 'dark'
                                    ? 'greyScale4'
                                    : 'greyScale5'
                            }
                        />
                    </TooltipBox>
                </ButtonDiv>
            </ButtonRowDiv>
        </PdfReaderButtonDiv>
    ) : tooltipState !== 'addSpaces' && tooltipState !== 'askAI' ? (
        <CreateButtons className="noDrag">
            <TopArea>
                {size === 'small' ? (
                    <>
                        <ButtonDiv
                            fullWidth
                            onMouseEnter={() => {
                                setRenderColorPicker(true)
                            }}
                            onMouseLeave={() => {
                                setRenderColorPicker(false)
                            }}
                            onMouseDown={(event) => {
                                if (event.altKey) {
                                    setTutorialId('annotatePages')
                                } else {
                                    const drawRectangle = false /* determine value here */
                                    createHighlight(drawRectangle, null, event)
                                }
                            }}
                        >
                            {/* <TooltipBox
                                placement={
                                    shouldShowTooltipsAbove ? 'top' : 'bottom'
                                }
                                tooltipText={
                                    <AnnotationTooltipText>
                                        <TopSection>
                                            <strong>Highlight</strong>
                                            {context === 'extension' && (
                                                <KeyboardShortcuts
                                                    size={'small'}
                                                    keys={
                                                        keyboardShortcuts?.createHighlight
                                                    }
                                                    getRootElement={
                                                        getRootElement
                                                    }
                                                />
                                            )}
                                        </TopSection>
                                        {context === 'extension' && (
                                            <SubSection>
                                                {' '}
                                                <strong>+</strong>
                                                <KeyboardShortcuts
                                                    size="small"
                                                    optional={'shift'}
                                                    getRootElement={
                                                        getRootElement
                                                    }
                                                />{' '}
                                                auto add to Spaces of page
                                            </SubSection>
                                        )}
                                        {context === 'extension' && (
                                            <HighlightColorContainer>
                                                {highlightColorsSettings?.map(
                                                    (item, i) => (
                                                        <HighlightColorBox
                                                            key={item.id}
                                                        >
                                                            <HighlightColorDisplay
                                                                color={RGBAobjectToString(
                                                                    item[
                                                                        'color'
                                                                    ],
                                                                )}
                                                            >
                                                                <HighlightColorShortCut>
                                                                    {i === 0
                                                                        ? 'default'
                                                                        : i}
                                                                </HighlightColorShortCut>
                                                            </HighlightColorDisplay>
                                                        </HighlightColorBox>
                                                    ),
                                                )}
                                            </HighlightColorContainer>
                                        )}
                                    </AnnotationTooltipText>
                                }
                                getPortalRoot={getRootElement}
                            > */}
                            <PrimaryAction
                                icon="highlight"
                                size={'small'}
                                padding={size === 'small' ? '1px' : '3px 8px'}
                                iconSize="18px"
                                iconColor={
                                    themeVariant === 'dark'
                                        ? 'greyScale7'
                                        : 'greyScale5'
                                }
                                type={'menuBar'}
                                innerRef={highlightButtonRef}
                            />
                            {/* </TooltipBox> */}
                        </ButtonDiv>
                        <ButtonDiv
                            onMouseDown={(event) => {
                                if (event.altKey) {
                                    setTutorialId('annotatePages')
                                } else {
                                    createAnnotation(event)
                                }
                            }}
                            fullWidth
                        >
                            <TooltipBox
                                placement={
                                    shouldShowTooltipsAbove ? 'top' : 'bottom'
                                }
                                tooltipText={
                                    <AnnotationTooltipText>
                                        <TopSection>
                                            <strong>Add Note</strong>
                                            <KeyboardShortcuts
                                                size={'small'}
                                                keys={
                                                    keyboardShortcuts?.createAnnotation
                                                }
                                                getRootElement={getRootElement}
                                            />
                                        </TopSection>
                                        {/* {context === 'extension' && (
                                            <SubSection>
                                                {' '}
                                                <strong>+</strong>
                                                <KeyboardShortcuts
                                                    size="small"
                                                    optional={'shift'}
                                                    getRootElement={
                                                        getRootElement
                                                    }
                                                />{' '}
                                                auto add to Spaces of page
                                            </SubSection>
                                        )} */}
                                    </AnnotationTooltipText>
                                }
                                getPortalRoot={getRootElement}
                            >
                                <PrimaryAction
                                    icon="commentAdd"
                                    size={'small'}
                                    padding={
                                        size === 'small' ? '0px' : '3px 8px'
                                    }
                                    iconSize="20px"
                                    iconColor={
                                        themeVariant === 'dark'
                                            ? 'greyScale7'
                                            : 'greyScale5'
                                    }
                                    type={'menuBar'}
                                    fullWidth
                                />
                            </TooltipBox>
                        </ButtonDiv>
                        {highlightButtonRef
                            ? renderColorPicker(highlightButtonRef)
                            : null}
                    </>
                ) : (
                    renderColorPickerButton && (
                        <ButtonDiv fullWidth>
                            {renderColorPickerButton()}
                        </ButtonDiv>
                    )
                )}
                {renderSpacesButton && (
                    <ButtonDiv
                        onClick={(event) => {
                            if (event.altKey) {
                                event.stopPropagation()
                                setTutorialId('organiseSpaces')
                            } else if (size === 'small') {
                                addToSpace(event)
                            }
                        }}
                        fullWidth
                    >
                        <TooltipBox
                            fullWidthTarget
                            tooltipText={
                                <AnnotationTooltipText>
                                    <TopSection>
                                        <strong>Add to Space</strong>
                                        <KeyboardShortcuts
                                            size={'small'}
                                            keys={
                                                keyboardShortcuts?.addToCollection
                                            }
                                            getRootElement={getRootElement}
                                        />
                                    </TopSection>
                                    {/* <SubSection>
                                        <SubSection>
                                            {' '}
                                            <strong>+</strong>
                                            <KeyboardShortcuts
                                                size="small"
                                                optional={'shift'}
                                                getRootElement={getRootElement}
                                            />{' '}
                                            auto add to Spaces of page
                                        </SubSection>
                                    </SubSection> */}
                                </AnnotationTooltipText>
                            }
                            placement={
                                shouldShowTooltipsAbove ? 'top' : 'bottom'
                            }
                            getPortalRoot={getRootElement}
                        >
                            {size === 'small' ? (
                                <PrimaryAction
                                    icon="plus"
                                    label={size === 'small' ? '' : 'Spaces'}
                                    width="100%"
                                    size={'small'}
                                    padding={
                                        size === 'small' ? '0px' : '3px 8px'
                                    }
                                    iconSize="20px"
                                    iconColor={
                                        themeVariant === 'dark'
                                            ? 'greyScale7'
                                            : 'greyScale5'
                                    }
                                    type={'menuBar'}
                                    fullWidth
                                />
                            ) : (
                                renderSpacesButton()
                            )}
                        </TooltipBox>
                    </ButtonDiv>
                )}
                {createLink && (
                    <ButtonDiv
                        onClick={(event) => {
                            if (event.altKey) {
                                setTutorialId('annotatePages')
                            } else {
                                createLink(event)
                            }
                        }}
                        fullWidth
                    >
                        <TooltipBox
                            placement={
                                shouldShowTooltipsAbove ? 'top' : 'bottom'
                            }
                            tooltipText={
                                <AnnotationTooltipText>
                                    <TopSection>
                                        <strong>Share Highlight</strong>
                                        <KeyboardShortcuts
                                            size={'small'}
                                            keys={
                                                keyboardShortcuts?.copyCurrentLink
                                            }
                                            getRootElement={getRootElement}
                                        />
                                    </TopSection>
                                </AnnotationTooltipText>
                            }
                            getPortalRoot={getRootElement}
                            fullWidthTarget
                        >
                            <PrimaryAction
                                icon="link"
                                iconSize="20px"
                                // label={size === 'small' ? '' : 'Share'}
                                label={
                                    size === 'small' ? (
                                        ''
                                    ) : linkCopyState === 'running' ? (
                                        <LoadingIndicator size={16} />
                                    ) : linkCopyState === 'success' ? (
                                        'Copied'
                                    ) : (
                                        'Share'
                                    )
                                }
                                size={'small'}
                                padding={size === 'small' ? '0px' : '3px 8px'}
                                iconColor={
                                    themeVariant === 'dark'
                                        ? 'greyScale7'
                                        : 'greyScale5'
                                }
                                type={'menuBar'}
                                fullWidth
                            />
                        </TooltipBox>
                    </ButtonDiv>
                )}
                {windowObject.location.href.includes('/pdfjs/viewer.html') && (
                    <ButtonDiv
                        onClick={(event) => {
                            if (event.altKey) {
                                setTutorialId('annotatePDFs')
                            } else {
                                const drawRectangle = true /* determine value here */
                                createHighlight(drawRectangle, null, event)
                                window.getSelection()?.empty()
                                hideTooltip()
                            }
                        }}
                        fullWidth
                    >
                        <TooltipBox
                            fullWidthTarget
                            tooltipText={
                                <AnnotationTooltipText>
                                    <TopSection>
                                        <strong>Draw Rectangle</strong>
                                    </TopSection>
                                    {context === 'extension' && (
                                        <>
                                            <SubSection>
                                                without selected text
                                            </SubSection>

                                            <TopSection>
                                                Highlight
                                                {context === 'extension' && (
                                                    <KeyboardShortcuts
                                                        size={'small'}
                                                        keys={
                                                            keyboardShortcuts?.createHighlight
                                                        }
                                                        getRootElement={
                                                            getRootElement
                                                        }
                                                    />
                                                )}
                                            </TopSection>

                                            <TopSection>
                                                Add Note
                                                {context === 'extension' && (
                                                    <KeyboardShortcuts
                                                        size={'small'}
                                                        keys={
                                                            keyboardShortcuts?.createAnnotation
                                                        }
                                                        getRootElement={
                                                            getRootElement
                                                        }
                                                    />
                                                )}
                                            </TopSection>
                                        </>
                                    )}
                                </AnnotationTooltipText>
                            }
                            placement={
                                shouldShowTooltipsAbove ? 'top' : 'bottom'
                            }
                            getPortalRoot={getRootElement}
                        >
                            <PrimaryAction
                                icon="rectangleDraw"
                                label={size === 'small' ? '' : 'Share'}
                                size={'small'}
                                padding={size === 'small' ? '0px' : '3px 8px'}
                                iconSize="20px"
                                iconColor={
                                    themeVariant === 'dark'
                                        ? 'greyScale7'
                                        : 'greyScale5'
                                }
                                type={'menuBar'}
                                fullWidth
                            />
                        </TooltipBox>
                    </ButtonDiv>
                )}
                {openAIInterface && context === 'extension' && (
                    <ButtonDiv fullWidth>
                        <TooltipBox
                            fullWidthTarget
                            tooltipText={
                                <AnnotationTooltipText>
                                    <TopSection>
                                        <strong>Ask & Summarise </strong>
                                        <KeyboardShortcuts
                                            size={'small'}
                                            keys={keyboardShortcuts?.askAI}
                                            getRootElement={getRootElement}
                                        />
                                    </TopSection>
                                </AnnotationTooltipText>
                            }
                            placement={
                                shouldShowTooltipsAbove ? 'top' : 'bottom'
                            }
                            getPortalRoot={getRootElement}
                        >
                            <PrimaryAction
                                icon={'stars'}
                                label={size === 'small' ? '' : 'Summarize'}
                                onClick={(event) => {
                                    if (event.altKey) {
                                        setTutorialId('askAI')
                                    } else {
                                        openAIInterface(event)
                                    }
                                }} // TODO: This is just a dummy el; actual click event is handled a few levels up. Restructure this
                                innerRef={askAIButtonRef}
                                width="100%"
                                size={'small'}
                                padding={size === 'small' ? '0px' : '3px 8px'}
                                iconSize="20px"
                                iconColor={
                                    themeVariant === 'dark'
                                        ? 'greyScale7'
                                        : 'greyScale5'
                                }
                                type={'menuBar'}
                                fullWidth
                            />
                        </TooltipBox>
                    </ButtonDiv>
                )}
                {size !== 'small' ? null : (
                    <ButtonDiv fullWidth onClick={closeTooltip}>
                        <TooltipBox
                            tooltipText={
                                <AnnotationTooltipText>
                                    <TopSection>
                                        <strong>Hide Tooltip</strong>
                                    </TopSection>
                                    {context === 'extension' && (
                                        <SubSection>
                                            +{' '}
                                            <KeyboardShortcuts
                                                size="small"
                                                optional={'shift'}
                                                getRootElement={getRootElement}
                                            />{' '}
                                            -click to disable
                                        </SubSection>
                                    )}
                                </AnnotationTooltipText>
                            }
                            placement="bottom"
                            getPortalRoot={getRootElement}
                        >
                            <Icon
                                filePath={'removeX'}
                                heightAndWidth="16px"
                                onClick={closeTooltip}
                                color={
                                    themeVariant === 'dark'
                                        ? 'greyScale5'
                                        : 'greyScale4'
                                }
                            />
                        </TooltipBox>
                    </ButtonDiv>
                )}
            </TopArea>
            {size != 'small' ? (
                <BottomArea>
                    {renderAIArea()}
                    {renderAnnotationEditArea()}
                </BottomArea>
            ) : null}
        </CreateButtons>
    ) : null
}

const TopArea = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    grid-gap: 5px;
    padding: 5px;
    width: 100%;
    box-sizing: border-box;
`
const BottomArea = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    grid-gap: 5px;

    width: 100%;
    height: 100%;
    min-width: 400px;
    min-height: 200px;
    border-top: 1px solid ${(props) => props.theme.colors.greyScale3};
`

const CopiedToClipboardText = styled.div`
    display: flex;
    align-items: center;
    justify-content: flex-start;
    grid-gap: 5px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 14px;
    white-space: nowrap;
    padding: 5px 10px;
`
const CreateButtons = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    height: fit-content;
    flex-direction: column;
    height: 100%;
`

const ButtonDiv = styled.button<{ fullWidth?: boolean }>`
    height: fit-content;
    width: fit-content;
    outline: none;
    border: none;
    background: none;
    cursor: pointer;
    padding: 0px;
    height: 24px;
    display: flex;
    align-items: center;
    flex-direction: row;
    grid-gap: 5px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 14px;
    flex: ${(props) => (props.fullWidth ? '1' : '0')};
    justify-content: center;
    width: 20%;
    overflow: hidden;

    span {
        white-space: nowrap; /* Prevents text from wrapping */
        overflow: hidden; /* Hides the overflow text */
        text-overflow: ellipsis; /* Adds the ellipsis */
        max-width: 70px; /* Define a width */
        display: block;
    }
`
const PdfReaderButtonDiv = styled.button`
    height: fit-content;
    width: fit-content;
    outline: none;
    border: none;
    background: none;
    cursor: pointer;
    padding: 0px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    padding: 5px;
    grid-gap: 10px;
    color: ${(props) => props.theme.colors.greyScale6};
    font-size: 14px;
`

const ButtonRowDiv = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    grid-gap: 5px;
`

const AnnotationTooltipText = styled.span`
    font-size: 12px;
    font-family: 'Satoshi', sans-serif;
    font-feature-settings: 'pnum' on, 'lnum' on, 'case' on, 'ss03' on, 'ss04' on,
        'liga' off;
    font-style: unset;
    letter-spacing: 0.3px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    grid-gap: 5px;
`

const SubSection = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
`

const TopSection = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    grid-gap: 5px;
    color: ${(props) => props.theme.colors.white};
`

const HighlightColorContainer = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    grid-gap: 10px;
    border-top: 1px solid ${(props) => props.theme.colors.greyScale4};
    margin-top: 10px;
    padding-top: 10px;
`

const HighlightColorBox = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    grid-gap: 5px;
`

const HighlightColorDisplay = styled.div<{ color: string }>`
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50px;
    background: ${(props) => props.color};
    border: 1px solid ${(props) => props.theme.colors.greyScale4};
    height: 24px;
    min-width: 24px;
    width: fit-content;
    padding: 0 3px;
`

const HighlightColorShortCut = styled.div`
    display: flex;
    align-items: center;
    justify-content: center;
    color: ${(props) => props.theme.colors.black};
    size: 14px;
`
