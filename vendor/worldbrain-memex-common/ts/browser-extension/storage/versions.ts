export const STORAGE_VERSIONS = {
    0: { version: new Date('2018-02-01') },
    1: { version: new Date('2018-07-01') },
    2: { version: new Date('2018-07-12') },
    3: { version: new Date('2018-07-14') },
    4: { version: new Date('2018-08-03') },
    5: { version: new Date('2018-08-04') },
    6: { version: new Date('2018-08-26') },
    7: { version: new Date('2018-12-13') },
    // 8: { version: new Date('2019-01-01') },
    8: { version: new Date('2019-01-04') },
    9: { version: new Date('2019-01-05') },
    10: { version: new Date('2019-02-02') },
    11: { version: new Date('2019-02-19') },
    12: { version: new Date('2019-04-22') },
    13: { version: new Date('2019-05-15') },
    14: { version: new Date('2019-05-17') },
    15: { version: new Date('2019-08-18') },
    16: { version: new Date('2019-08-21') },
    17: { version: new Date('2019-08-29') },
    18: { version: new Date('2019-09-13') },
    19: { version: new Date('2020-06-03') },
    20: { version: new Date('2020-07-15') },
    21: { version: new Date('2020-08-07') },
    22: { version: new Date('2020-10-13') },
    23: { version: new Date('2020-10-18') },
    24: { version: new Date('2021-04-12') },
    25: { version: new Date('2021-05-26') }, // cloud introduced
    26: { version: new Date('2021-09-07') }, // content locators introduced
    27: { version: new Date('2021-12-02') }, // page activity indicator introduced
    28: { version: new Date('2022-12-06') }, // type field introduced to customLists (already used on sharedList)
    29: { version: new Date('2023-04-28') }, // copy paste template output format introduced
    30: { version: new Date('2023-05-03') }, // followed list type introduced+followed list entry sharedListEntry ref field
    31: { version: new Date('2023-09-13') }, // images table introduced
    32: { version: new Date('2023-09-15') }, // private field added to sharedAnnotationMetadata
    33: { version: new Date('2023-11-02') }, // colored highlights
    34: { version: new Date('2023-11-03') }, // PDF uploads
    35: { version: new Date('2023-12-08') }, // added remoteId index to sharedListMetadata
    36: { version: new Date('2023-12-12') }, // customListTree table added
    37: { version: new Date('2024-02-15') }, // order field added to templates table
    38: { version: new Date('2024-03-05') }, // academic citations support added, bringing in pageMetadata and pageEntities collections
    39: { version: new Date('2024-05-07') }, // added created timestamp indices on list entry collections
    40: { version: new Date('2026-12-24') }, // local change log and sync checkpoints
    41: { version: new Date('2026-12-25') }, // annotations keep their page version
}
