export declare const removeDupeWords: (text?: string) => string;
export default function transform({ text, lang }: {
    text?: string;
    lang?: string;
}): {
    text: any;
    lenBefore: number;
    lenAfter: any;
};
