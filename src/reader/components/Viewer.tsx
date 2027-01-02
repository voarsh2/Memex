import { whilePageKept } from '@worldbrain/memex-common/ts/consumption-progress/sessions'
import React from 'react'
import LoadingIndicator from '@worldbrain/memex-common/ts/common-ui/components/loading-indicator'
import styled from 'styled-components'
import { colorText } from 'src/common-ui/components/design-library/colors'
import { readable, consumptionProgress } from 'src/util/remote-functions-background'
import { ReadingDomTracker } from '@worldbrain/memex-common/ts/consumption-progress/reading-dom-tracker'
import { readingResourceKey } from '@worldbrain/memex-common/ts/consumption-progress/progress'
import { onProgressChange } from 'src/consumption-progress/changes'
import type { ReadingConsumptionProgress } from '@worldbrain/memex-common/ts/consumption-progress/types'

interface Props {
    fullUrl: string
    onInit?: ({ url }) => void
}

interface State {
    loading: boolean
    readerHtml: { __html: string }
    progress: ReadingConsumptionProgress | null
}

export default class Viewer extends React.Component<Props, State> {
    state: State = { loading: true, readerHtml: null, progress: null }
    private readingTracker?: ReadingDomTracker
    private disposed = false
    private stopListening?: () => void
    private _readerContainerRef: React.RefObject<HTMLDivElement>

    constructor(props: Props) {
        super(props)
        this._readerContainerRef = React.createRef<HTMLDivElement>()
    }

    async componentDidMount() {
        const url = this.props.fullUrl
        const article = (await readable.readableExists(url))
            ? await readable.getReadableVersion(url)
            : await readable.parseAndSaveReadable({ fullUrl: url })

        await this.renderArticle(article)
        if (this.disposed) return
        this.setState({ loading: false }, () => {
            const content = this._readerContainerRef.current
            let scroller = content?.parentElement
            while (scroller && scroller.scrollHeight <= scroller.clientHeight) {
                scroller = scroller.parentElement
            }
            this.readingTracker = new ReadingDomTracker({
                sourceUrl: url,
                document,
                scrollElement: scroller ?? undefined,
                store: {
                    getReading: resourceKey => consumptionProgress.getReadingConsumptionProgress({ resourceKey }),
                    saveReading: whilePageKept(
                        () => consumptionProgress.isPageKept({ url }),
                        progress => consumptionProgress.setReadingConsumptionProgress(progress),
                    ),
                },
                onLoaded: progress => !this.disposed && this.setState({ progress }),
                onSaved: progress => !this.disposed && this.setState({ progress }),
                onError: error => console.warn('Reading progress unavailable', error),
            })
            void this.readingTracker.start()
            this.stopListening = onProgressChange((keys) => {
                if (keys.includes(readingResourceKey(url))) {
                    void this.readingTracker?.refresh()
                }
            })
        })

        this.props.onInit?.({ url })
    }

    componentWillUnmount() {
        this.disposed = true
        this.stopListening?.()
        void this.readingTracker?.stop()
    }

    getHostName() {
        return new URL(this.props.fullUrl).hostname
    }

    renderArticle = (article) => {
        const readingTime = Math.floor(article.length / 5 / 268)

        const hostName = this.getHostName()

        const HTML =
            '<div>' +
            '<h1>' +
            article.title +
            '</h1>' +
            '<span id="readingTime">' +
            readingTime +
            ' min' +
            '</span>' +
            '<span id="separator"> - </span>' +
            '<span id="domain">' +
            hostName +
            '</span>' +
            '<span id="separator"> - </span>' +
            '<span id="visitUrl">' +
            '<a target="_blank" href="' +
            this.props.fullUrl +
            '">Visit Original</a>' +
            '</span>' +
            '<div id="hLine"></div>' +
            '<div>' +
            // ((article.content?.length ?? 0) === 0)
            //     ? article.textContent
            //     : article.content + '</div>' + '</div>'
            article.content +
            '</div>' +
            '</div>'

        this.setState({ readerHtml: { __html: HTML } })
        // this._readerContainerRef.current.innerHTML = HTML
    }

    render() {
        if (this.state.loading) {
            return <LoadingIndicator />
        }

        return (
            <>
                {this.state.progress && !this.state.progress.completed &&
                    this.state.progress.positionRatio > 0 && (
                        <button onClick={() => this.readingTracker?.resume()}>
                            Resume reading · {Math.round(this.state.progress.positionRatio * 100)}%
                        </button>
                    )}
            <Content
                ref={this._readerContainerRef}
                dangerouslySetInnerHTML={this.state.readerHtml}
            />
            </>
        )
    }
}

const Content = styled.div`
    color: ${(props) => props.theme.colors.primary};

    & img {
        max-width: 800px !important;
        width: 80%;
        margin: 20px 20px;
    }

    & h1 {
        margin-bottom: 0.3em;
    }

    & h1 > span {
        font-size: 26px;
        font-weight: 600;
    }

    & #hLine {
        border-bottom: 1px #cacaca solid
        width: 100%
    }

    & blockquote {
        font-style: italic;
        font-weight: 400;
        background: #ececec;
        border-radius: 8px;
        padding: 10px 35px;

        & span,
            p,
            div,
            a {
            font-style: italic;
            font-weight: 400;
        }
    }

    & figcaption {

        font-size: 14px;

        & span, p, div {
            font-size: 14px;
        }
    }

    & h2 > span {
        font-size: 22px;
        font-weight: 600;
    }

    & h3 > span {
        font-size: 20px;
        font-weight: 600;
    }

    & picture {
        display: flex;
        justify-content: center;
    }

    & p,
    div,
    span {
        font-style: normal;
        font-weight: 300;
        font-size: 18px;
        line-height: 1.4;
        margin-top: 20px;
        text-align: left;
        color: ${colorText};
        width: 100%;
        max-width: 800px;
    }

    & #separator {
        padding: 0 10px
    }

    & #readingTime {
        font-weight: 600;
    }

    & table {
        width: 100%;
        max-width: 800px;
    }
`
