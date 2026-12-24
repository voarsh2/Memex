interface Version {
    date: Date
}

export const STORAGE_VERSIONS: { [version: number]: Version } = {
    0: { date: new Date('2020-06-22') },
    1: { date: new Date('2020-07-29') },
    2: { date: new Date('2020-08-26') },
    3: { date: new Date('2020-10-21') },
    4: { date: new Date('2020-12-10') },
    5: { date: new Date('2021-01-12') },
    6: { date: new Date('2021-01-15') },
    7: { date: new Date('2021-03-02') },
    8: { date: new Date('2021-05-12') },
    9: { date: new Date('2021-09-13') },
    10: { date: new Date('2021-11-16') },
    11: { date: new Date('2022-02-14') },
    12: { date: new Date('2022-07-29') },
    13: { date: new Date('2022-08-22') },
    14: { date: new Date('2022-10-01') },
    15: { date: new Date('2023-02-25') },
    16: { date: new Date('2023-09-15') }, // Added the sharedListEmailInvite collection
    17: { date: new Date('2023-10-12') }, // Added sharedListDeleteAction collection
    18: { date: new Date('2023-11-08') }, // Added first public API version
    19: { date: new Date('2023-11-28') }, // PDF uploads
    20: { date: new Date('2023-12-12') }, // personalListTree+sharedListTree tables added
    21: { date: new Date('2024-03-07') }, // Added fields on personalContentMetadata+personalContentEntity table added
    22: { date: new Date('2025-02-04') }, // Added bluesky support
}
