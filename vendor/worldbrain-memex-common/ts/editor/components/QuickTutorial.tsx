import * as React from 'react'
import styled from 'styled-components'
import { getKeyName } from '../../utils/os-specific-key-names'
import type {
    Shortcut,
    BaseKeyboardShortcuts,
} from '../../browser-extension/keyboard-shortcuts/types'
import {
    shortcuts,
    ShortcutElData,
} from '../../browser-extension/keyboard-shortcuts/data'
import KeyboardShortcuts from '../../common-ui/components/keyboard-shortcuts'
import { TooltipBox } from '../../common-ui/components/tooltip-box'
import Icon from '../../common-ui/components/icon'

interface State {
    isLoading: boolean
    infoModeShortcuts: boolean
}

export interface Props {
    shortcutsData: ShortcutElData[]
    getKeyboardShortcutsState?: () => Promise<BaseKeyboardShortcuts>
    onClickOutside?: () => void
    onSettingsClick?: () => void
    markdownHelpOnTop?: boolean
    hideShortCutSection?: boolean
    hideEditorTutorials?: boolean
    getRootElement: () => HTMLElement
}

class QuickTutorial extends React.PureComponent<Props, State> {
    state: State = {
        isLoading: true,
        infoModeShortcuts: true,
    }
    private keyboardShortcuts: BaseKeyboardShortcuts
    static MOD_KEY = getKeyName({ key: 'mod' })
    static ALT_KEY = getKeyName({ key: 'alt' })

    static defaultProps: Pick<Props, 'shortcutsData'> = {
        shortcutsData: shortcuts,
    }

    async componentDidMount() {
        if (!this.props.hideShortCutSection) {
            this.keyboardShortcuts =
                (await this.props.getKeyboardShortcutsState()) ?? undefined
        }
        this.setState({ isLoading: false })
    }

    private getOnlyShortcut = (name: string) => {
        if (this.state.isLoading) {
            return null
        }

        const shortcutString = (this.keyboardShortcuts[name] as Shortcut)
            ?.shortcut

        return shortcutString.split('+')
    }

    handleClickOutside = () => {
        this.props.onClickOutside()
    }

    render() {
        return (
            <MarkdownHelpContainer>
                {!this.props.hideShortCutSection && (
                    <SectionShortCuts>
                        <FormattingTitleBox>
                            <SectionTitle>Keyboard Shortcuts</SectionTitle>{' '}
                            <TooltipBox
                                placement="bottom"
                                tooltipText={'Modify Keyboard Shortcuts'}
                                getPortalRoot={this.props.getRootElement}
                            >
                                <Icon
                                    onClick={() => this.props.onSettingsClick()}
                                    filePath={'settings'}
                                    color={'prime1'}
                                    heightAndWidth={'20px'}
                                />
                            </TooltipBox>
                        </FormattingTitleBox>
                        <TutorialTable>
                            <tr>
                                <TutorialTitle>
                                    Quick Save & Index Page
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'createBookmark',
                                        )}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            <tr>
                                <TutorialTitle>
                                    Highlight selected text
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'createHighlight',
                                        )}
                                        optional={'Shift'}
                                        optionalTooltipText={
                                            <span>
                                                Optional:
                                                <br /> Immediately make public
                                            </span>
                                        }
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            <tr>
                                <TutorialTitle>
                                    Add note to selected text
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'createAnnotation',
                                        )}
                                        optional={'Shift'}
                                        optionalTooltipText={
                                            <span>
                                                Optional:
                                                <br /> Immediately make public
                                            </span>
                                        }
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            <tr>
                                <TutorialTitle>
                                    Add page to Spaces
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'addToCollection',
                                        )}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            <tr>
                                <TutorialTitle>Open Sidebar</TutorialTitle>
                                <td> </td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'toggleSidebar',
                                        )}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            <tr>
                                <TutorialTitle>
                                    Summarise page or selected text
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut('askAI')}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            {/* <tr>
                                <TutorialTitle>Add note to page</TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'addComment',
                                        )}
                                    />
                                </td>
                            </tr> */}
                            <tr>
                                <TutorialTitle>
                                    Search pages and annotations
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'openDashboard',
                                        )}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                            {/* <tr>
                            <TutorialTitle>Add tag(s) to page</TutorialTitle>
                            <td></td>
                            <td>
                                <ShortCuts>
                                    {this.getOnlyShortcut('addTag')}
                                </ShortCuts>
                            </td>
                        </tr> */}
                            <tr>
                                <TutorialTitle>
                                    Toggle highlights on page
                                </TutorialTitle>
                                <td></td>
                                <td>
                                    <KeyboardShortcuts
                                        keys={this.getOnlyShortcut(
                                            'toggleHighlights',
                                        )}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </td>
                            </tr>
                        </TutorialTable>
                    </SectionShortCuts>
                )}
                {!this.props.hideEditorTutorials && (
                    <SectionMarkdown markdownTop={this.props.markdownHelpOnTop}>
                        <TutorialTable>
                            <FormattingTitleBox>
                                <SectionTitle>Editor Formatting</SectionTitle>
                                <InfoModeToggle
                                    onClick={() =>
                                        this.setState({
                                            infoModeShortcuts: !this.state
                                                .infoModeShortcuts,
                                        })
                                    }
                                >
                                    {this.state.infoModeShortcuts === true ? (
                                        <>
                                            <InfoModeText active>
                                                Shortcuts
                                            </InfoModeText>
                                            <InfoModeText>
                                                Markdown
                                            </InfoModeText>
                                        </>
                                    ) : (
                                        <>
                                            <InfoModeText>
                                                Shortcuts
                                            </InfoModeText>
                                            <InfoModeText active>
                                                Markdown
                                            </InfoModeText>
                                        </>
                                    )}
                                </InfoModeToggle>
                            </FormattingTitleBox>
                            <tr>
                                <td>
                                    <b>Bold</b>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    **bold**
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[QuickTutorial.MOD_KEY, 'B']}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <i>Italic</i>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    *italic*
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[QuickTutorial.MOD_KEY, 'I']}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <Link
                                        href="https://memex.garden/tutorials"
                                        target="_blank"
                                    >
                                        Link
                                    </Link>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    Highlight text and paste url
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[QuickTutorial.MOD_KEY, 'V']}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>YouTube timestamp</td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    <a
                                        target="_blank"
                                        href="https://youtu.be/VIVIegSt81k?t=75"
                                    >
                                        [1:15]
                                    </a>
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[QuickTutorial.MOD_KEY, 'Y']}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <img
                                        height={'20px'}
                                        width={'20px'}
                                        src="https://cdn.wccftech.com/wp-content/uploads/2015/03/Fallout-4-2.png"
                                    />
                                    Images References
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    Copy&paste or drag in editor
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[QuickTutorial.MOD_KEY, 'V']}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>

                            <tr>
                                <td>
                                    <ol>
                                        <li>Ordered List</li>
                                    </ol>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    1. Item One
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            'shift',
                                            QuickTutorial.MOD_KEY,
                                            '7',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <ul>
                                        <li>Bullet List</li>
                                    </ul>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    - Item One or * Item One
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            'shift',
                                            QuickTutorial.MOD_KEY,
                                            '8',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <blockquote>Block Quote</blockquote>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    {'>'} this is the quote
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            'shift',
                                            QuickTutorial.MOD_KEY,
                                            'B',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <h1>Heading 1</h1>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    # Heading 1
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            QuickTutorial.MOD_KEY,
                                            QuickTutorial.ALT_KEY,
                                            '1',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <h2>Heading 2</h2>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    ## Heading 2
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            QuickTutorial.MOD_KEY,
                                            QuickTutorial.ALT_KEY,
                                            '2',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <h3>Heading 3</h3>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    ### Heading 3
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            QuickTutorial.MOD_KEY,
                                            QuickTutorial.ALT_KEY,
                                            '3',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <code>Inline Code</code>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    `inline Code``
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            'shift',
                                            QuickTutorial.MOD_KEY,
                                            'E',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <CodeBlock>
                                        Multi-Line <br />
                                        Code Block
                                    </CodeBlock>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    ```code blocks```
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            QuickTutorial.MOD_KEY,
                                            QuickTutorial.ALT_KEY,
                                            'C',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                            <tr>
                                <td>
                                    <s>Strikethrough</s>
                                </td>
                                <FormattingHelpDetail
                                    active={!this.state.infoModeShortcuts}
                                >
                                    ~~Strikethrough~~
                                </FormattingHelpDetail>
                                <FormattingHelpDetail
                                    active={this.state.infoModeShortcuts}
                                >
                                    <KeyboardShortcuts
                                        keys={[
                                            'shift',
                                            QuickTutorial.MOD_KEY,
                                            'X',
                                        ]}
                                        getRootElement={
                                            this.props.getRootElement
                                        }
                                    />
                                </FormattingHelpDetail>
                            </tr>
                        </TutorialTable>
                    </SectionMarkdown>
                )}
                {/* <SectionRest>
                    <SectionRestTitle>
                        <SectionTitle>Workflow Tutorials </SectionTitle>
                        <ActionButton
                            onClick={() =>
                                window.open('https://memex.garden/tutorials')
                            }
                        >
                            View All Tutorials
                        </ActionButton>
                    </SectionRestTitle>
                    <TutorialBlock
                        onClick={() =>
                            window.open(
                                'https://links.memex.garden/tutorials/sharing-collections-pages-highlights',
                            )
                        }
                    >
                        <TutorialTitle>
                            Sharing collections, annotated pages and highlights
                        </TutorialTitle>
                    </TutorialBlock>
                    <TutorialBlock
                        onClick={() =>
                            window.open(
                                'https://links.memex.garden/tutorials/importing-to-memex-from-other-services',
                            )
                        }
                    >
                        <TutorialTitle>
                            Importing to Memex from other services
                        </TutorialTitle>
                    </TutorialBlock>
                    <TutorialBlock
                        onClick={() =>
                            window.open(
                                'https://links.memex.garden/tutorials/export-data-locally-or-cloud',
                            )
                        }
                    >
                        <TutorialTitle>
                            Export your data locally & to any cloud provider
                        </TutorialTitle>
                    </TutorialBlock>
                    <TutorialBlock
                        onClick={() =>
                            window.open(
                                'https://links.memex.garden/tutorials/text-export-templates',
                            )
                        }
                    >
                        <TutorialTitle>Text Export Templates</TutorialTitle>
                    </TutorialBlock>
                    <SectionRestTitle>Getting Support</SectionRestTitle>
                    <TutorialBlock
                        onClick={() =>
                            window.open('https://links.memex.garden/onboarding')
                        }
                    >
                        <TutorialTitle>☎️ Book Onboarding Call</TutorialTitle>
                    </TutorialBlock>
                    <TutorialBlock
                        onClick={() =>
                            window.open('https://links.memex.garden/chat')
                        }
                    >
                        <TutorialTitle>💬 Chat with support</TutorialTitle>
                    </TutorialBlock>
                    <TutorialBlock
                        onClick={() =>
                            window.open('https://community.memex.garden')
                        }
                    >
                        <TutorialTitle>✍🏽 Visit Forum</TutorialTitle>
                    </TutorialBlock>
                    <TutorialBlock
                        onClick={() =>
                            window.open(
                                'https://links.memex.garden/announcements/pioneer-plan',
                            )
                        }
                    >
                        <TutorialTitle>
                            💸 Get an early bird discount
                        </TutorialTitle>
                    </TutorialBlock>
                </SectionRest> */}
            </MarkdownHelpContainer>
        )
    }
}
const ModifyButton = styled.div`
    color: ${(props) => props.theme.colors.prime1};
    font-size: 14px;
    cursor: pointer;
`

const FormattingHelpDetail = styled.div<{ active }>`
    display: ${(props) => (props.active ? 'flex' : 'none')};
`

const InfoModeToggle = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    border-radius: 4px;
    width: max-content;
    cursor: pointer;
    height: 20px;
    user-select: none;
`

const InfoModeText = styled.div<{ active?: boolean }>`
    color: ${(props) => props.theme.colors.white};
    font-size: 12px;
    background: ${(props) => props.active && props.theme.colors.greyScale3};
    width: 70px;
    height: fill-available;
    display: flex;
    justify-content: center;
    align-items: center;
    user-select: none;
`

const FormattingTitleBox = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    z-index: 2;
`

const ShortCutContainer = styled.div`
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
    justify-content: center;
`

const ActionButton = styled.div`
    color: ${(props) => props.theme.colors.prime1};
    font-size: 14px;
    cursor: pointer;
    font-weight: bold;
`

const SectionShortCuts = styled.div`
    margin: 15px 15px 10px 15px;
    display: flex;
    flex-direction: column;
    order: 2;
`

const SectionMarkdown = styled.div<{ markdownTop: boolean }>`
    margin: 15px 15px 10px 15px;
    display: flex;
    flex-direction: column;
    order: ${(props) => (props.markdownTop === true ? 1 : 3)};
`

const SectionRest = styled.div`
    order: 4;
    padding-bottom: 25px;
`

const SectionRestTitle = styled.div`
    font-size: 16px;
    color: ${(props) => props.theme.colors.white};
    display: flex;
    font-weight: bold;
    margin-bottom: 5px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 15px 15px 0 15px;

    & last-child {
        padding-top: 25px;
    }
`

const SectionTitle = styled.div`
    font-size: 16px;
    color: ${(props) => props.theme.colors.white};
    display: flex;
    font-weight: bold;
    justify-content: space-between;
    align-items: center;
`

const tutorialPanel = styled.div`
    all: initial;
    font-family: sans-serif;
    font-size: 12px;
`

const TutorialBox = styled.div`
    background: white;
`

const TutorialBlock = styled.div`
    display: flex;
    justify-content: space-between;
    height: 40px;
    align-items: center;
    cursor: pointer;
    padding: 0 10px;
    margin: 0 5px;
    border-radius: 5px;

    &:hover {
        outline: 1px solid ${(props) => props.theme.colors.greyScale3};
    }
`

const TutorialTitle = styled.div`
    font-size: 14px;
    color: ${(props) => props.theme.colors.greyScale6};
`

const TutorialTable = styled.table`
    width: 100%;
    font-size: 14px;

    & tr {
        height: 40px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        color: ${(props) => props.theme.colors.white};
    }

    td {
        display: flex;
        flex-direction: flex-start;
        align-items: center;
    }

    td:first-child {
        width: 50px;
        white-space: nowrap;
    }

    td:nth-child(2) {
        white-space: nowrap;
        text-align: center;
    }

    & td:last-child {
        display: flex;
        justify-content: flex-end;
        width: 50px;
        font-size: 14px;
        white-space: nowrap;
        display: flex;
        align-items: center;

        & span {
            margin-right: 5px;
        }
    }

    & code {
        padding: 2px 3px 1px;
        border: 1px solid #e01e5a;
        border-radius: 3px;
        background-color: ${(props) => props.theme.colors.greyScale3};
        color: #e01e5a;
        font-size: 14px;
        font-family: Monaco, Menlo, Consolas, Courier New, monospace !important;
    }

    & ul {
        margin-inline-start: -20px;
    }

    & ol {
        margin-inline-start: -20px;
    }

    & h1 {
        font-size: 18px;
    }

    & h2 {
        font-size: 16px;
    }

    & h3 {
        font-size: 14px;
    }

    & blockquote {
        border-left: #5cd9a6 3px solid;
        margin-inline-start: 0px;
        margin-inline-end: 0px;
        padding-left: 10px;
    }
`

const CodeBlock = styled.pre`
    width: fit-content;
    border: 1px solid ${(props) => props.theme.colors.greyScale3};
    border-radius: 3px;
    background-color: ${(props) => props.theme.colors.greyScale3};
    padding: 5px;
    font-family: 'Monaco', 'Menlo', 'Consolas', 'Courier New', monospace !important;
`

const Highlight = styled.div`
    background-color: yellow;
`

const Link = styled.a`
    color: ${(props) => props.theme.colors.prime1};
`

const ShortCuts = styled.div`
    border: 1px solid ${(props) => props.theme.colors.prime2};
    border-radius: 3px;
    padding: 2px 5px;
    font-size: 12px;
    width: fit-content;
    align-self: flex-end;
    color: ${(props) => props.theme.colors.white};
`

const FormattingTitle = styled.div`
    font-size: 16px;
    color: #c0c0c0;
    display: flex;
    justify-content: space-between;
    align-items: center;
`

const MarkdownHelpContainer = styled.div`
    display: flex;
    flex-direction: column;
    overflow: scroll;
    height: fit-content;
    padding: 10px;
    width: 380px;

    &:host {
        all: initial;
    }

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

const ShiftShare = styled.span`
    margin-right: 0px;
    font-size: 11px;
`

export default QuickTutorial
