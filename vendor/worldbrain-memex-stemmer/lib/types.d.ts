export declare type VisitInput = number;
export declare type BookmarkInput = number;
export declare type PageID = string;
export declare type PageScore = number;
export declare type SearchResult = [PageID, PageScore];
export declare type TermsIndexName = 'terms' | 'urlTerms' | 'titleTerms';
export declare type PageResultsMap = Map<PageID, PageScore>;
export interface SearchParams {
    domains: string[];
    domainsExclude: string[];
    tags: string[];
    terms: string[];
    termsExclude: string[];
    bookmarks: boolean;
    endDate?: number;
    startDate?: number;
    skip?: number;
    limit?: number;
    lists: string[];
}
export interface FilteredURLs {
    include: Set<string>;
    exclude: Set<string>;
    isDataFiltered: boolean;
    isAllowed(url: string): boolean;
}
export interface VisitInteraction {
    duration: number;
    scrollPx: number;
    scrollPerc: number;
    scrollMaxPx: number;
    scrollMaxPerc: number;
}
export interface PageAddRequest {
    pageDoc: PageDoc;
    visits: VisitInput[];
    bookmark: BookmarkInput;
    rejectNoContent?: boolean;
}
export interface PageDoc {
    content: Partial<PageContent>;
    url: string;
    favIconURI?: string;
    screenshotURI?: string;
    [extra: string]: any;
}
export interface PageContent {
    fullText: string;
    title: string;
    lang?: string;
    canonicalUrl?: string;
    description?: string;
    keywords?: string[];
}
export interface PipelineReq {
    pageDoc: PageDoc;
    rejectNoContent?: boolean;
}
export interface PipelineRes {
    url: string;
    fullUrl: string;
    fullTitle: string;
    domain: string;
    hostname: string;
    tags: string[];
    terms: string[];
    urlTerms: string[];
    titleTerms: string[];
    favIconURI?: string;
    screenshotURI?: string;
    text: string;
}
