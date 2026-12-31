/* The projects, in two forms: the CV's two lists, and the home page's shelf of
   apps with the open source list under it.

   `projectCards` is what the CV prints. `selected` are the full entries: tags,
   a title, and a description shown as its sentences, one bullet each. `other`
   is the compact list after them: a name, a one-line `line`, and every link.
   `shelfApps` is what the home page shows: an icon each, and for the chosen
   one a picture, a short line, its devices and its links. `openSource` is the
   list below it.

   Entries are composed from string codes; the lists and their links are
   structure, not copy. Display order is each array; the p<n> codes are
   identifiers, not positions, so an entry can move without renumbering every
   other one in three catalogs. The two forms share names and codes, not
   layout: a project added to one has to be added to the other if it belongs
   on both, and cv.test.mjs lists the few that do not.

   `repos` is a list because one project can span several repositories. A
   repo's `name` labels its link; without one the link carries the project's
   name. Repository names are identifiers, not copy, which is why they live
   here rather than in the catalogs. */

/** The CV's two lists, in display order. `s` resolves a string code for one locale. */
export function projectCards(s) {
    return {
        selected: [
            {
                tags: s("p7_tags"), name: s("p7_name"), description: s("p7_desc"),
                siteURL: "https://sideshore.org/",
                appStoreURL: "https://apps.apple.com/app/sideshore/id6820650870", repos: [],
            },
            {
                tags: s("p8_tags"), name: s("p8_name"), description: s("p8_desc"),
                appStoreURL: null,
                repos: [
                    { name: "zhen-core", url: "https://github.com/zhen-swift/zhen-core" },
                    { name: "zhen-app", url: "https://github.com/zhen-swift/zhen-app" },
                    { name: "zhen-study", url: "https://github.com/zhen-swift/zhen-study" },
                ],
            },
            {
                tags: s("p12_tags"), name: s("p12_name"), description: s("p12_desc"),
                appStoreURL: null, repos: [{ url: "https://github.com/JCTec/SoundView" }],
            },
            {
                tags: s("p2_tags"), name: s("p2_name"), description: s("p2_desc"),
                appStoreURL: "https://apps.apple.com/app/mythlog/id6797111874", repos: [],
            },
        ],
        other: [
            {
                name: s("p14_name"), line: s("p14_line"),
                siteURL: "https://moodflow.org/",
                appStoreURL: "https://apps.apple.com/app/moodflow/id6839636045", repos: [],
            },
            {
                name: s("p1_name"), line: s("p1_line"),
                appStoreURL: "https://apps.apple.com/app/tapper-counters/id6475695007",
                repos: [{ url: "https://github.com/JCTec/Tapper" }],
            },
            {
                name: s("p4_name"), line: s("p4_line"),
                appStoreURL: "https://apps.apple.com/app/ibase/id1346871946",
                repos: [{ url: "https://github.com/JCTec/iBase" }],
            },
            {
                name: s("p3_name"), line: s("p3_line"),
                appStoreURL: null, repos: [{ url: "https://github.com/swift-calendar/icalendarkit" }],
            },
            { name: s("p11_name"), line: s("p11_line"), appStoreURL: null, repos: [] },
            {
                name: s("p9_name"), line: s("p9_line"),
                appStoreURL: null, repos: [{ url: "https://github.com/JCTec/jc-root.xyz" }],
            },
            {
                name: s("p13_name"), line: s("p13_line"),
                appStoreURL: null,
                repos: [
                    { name: "musee-rodin-companion-ios", platform: "iOS", url: "https://github.com/JCTec/musee-rodin-companion-ios" },
                    { name: "musee-rodin-companion-android", platform: "Android", url: "https://github.com/JCTec/musee-rodin-companion-android" },
                ],
            },
        ],
    };
}

/** A card's outbound links in the order the CV prints them: the site, the App
    Store, then each repository. */
export function projectLinks(project) {
    return [
        ...(project.siteURL ? [{ kind: "site", url: project.siteURL }] : []),
        ...(project.appStoreURL
            ? [{ kind: "appStore", url: project.appStoreURL, name: project.name }]
            : []),
        ...project.repos.map((repo) => ({
            kind: "repo", url: repo.url, name: repo.name ?? project.name,
            ...(repo.platform ? { platform: repo.platform } : {}),
        })),
    ];
}

/** The home page's shelf, in display order. `slug` is the panel's address
    (`/#mythlog`) and names its two files under /icons/projects/: `<slug>.webp`,
    the picture, and `<slug>-icon.webp`. `links` are worded for the shelf
    already; a project with none shows "Coming soon" in their place. */
export function shelfApps(s) {
    const appStore = (url) => ({ label: s("link_short_appstore"), url });
    const macAppStore = (url) => ({ label: s("link_short_macappstore"), url });
    const site = (url) => ({ label: s("link_short_site"), url });
    const code = (url) => ({ label: s("link_short_repo"), url });
    return [
        {
            slug: "sideshore", name: s("p7_name"), line: s("p7_short"),
            devices: s("p7_devices"), imageAlt: s("p7_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/sideshore/id6820650870"),
                site("https://sideshore.org/"),
            ],
        },
        {
            slug: "mythlog", name: s("p2_name"), line: s("p2_short"),
            devices: s("p2_devices"), imageAlt: s("p2_shot_alt"),
            links: [
                macAppStore("https://apps.apple.com/app/mythlog/id6797111874"),
            ],
        },
        {
            slug: "moodflow", name: s("p14_name"), line: s("p14_short"),
            devices: s("p14_devices"), imageAlt: s("p14_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/moodflow/id6839636045"),
                site("https://moodflow.org/"),
            ],
        },
        {
            slug: "dyslexify", name: s("p15_name"), line: s("p15_short"),
            devices: s("p15_devices"), imageAlt: s("p15_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/dyslexify/id6808084266"),
                code("https://github.com/JCTec/Dyslexify"),
            ],
        },
        {
            slug: "tapper", name: s("p1_name"), line: s("p1_short"),
            devices: s("p1_devices"), imageAlt: s("p1_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/tapper-counters/id6475695007"),
                code("https://github.com/JCTec/Tapper"),
            ],
        },
        {
            slug: "ibase", name: s("p4_name"), line: s("p4_short"),
            devices: s("p4_devices"), imageAlt: s("p4_shot_alt"),
            links: [
                appStore("https://apps.apple.com/app/ibase/id1346871946"),
                code("https://github.com/JCTec/iBase"),
            ],
        },
        {
            slug: "rootwater", name: s("p18_name"), line: s("p18_short"),
            devices: s("p18_devices"), imageAlt: s("p18_shot_alt"),
            links: [],
        },
        {
            slug: "songerie", name: s("p19_name"), line: s("p19_short"),
            devices: s("p19_devices"), imageAlt: s("p19_shot_alt"),
            links: [],
        },
        {
            slug: "prettyfiction", name: s("p20_name"), line: s("p20_short"),
            devices: s("p20_devices"), imageAlt: s("p20_shot_alt"),
            links: [],
        },
        {
            slug: "perch", name: s("p16_name"), line: s("p16_short"),
            devices: s("p16_devices"), imageAlt: s("p16_shot_alt"),
            links: [],
        },
    ];
}

/** The home page's open source list, under the shelf, in display order: what is
    public as code and has no store page. An app that is on a store stays on the
    shelf and links its code there. `slug` is the entry's address. */
export function openSource(s) {
    // A project with one repository per platform names the platform, so its
    // links do not all read "Code".
    const code = (url, platform) => ({
        label: s("link_short_repo") + (platform ? ` (${platform})` : ""), url,
    });
    return [
        {
            slug: "zhen", name: s("p8_name"), line: s("p8_short"), devices: s("p8_devices"),
            links: [
                code("https://github.com/zhen-swift"),
            ],
        },
        {
            slug: "soundview", name: s("p12_name"), line: s("p12_short"), devices: s("p12_devices"),
            links: [
                code("https://github.com/JCTec/SoundView"),
            ],
        },
        {
            slug: "rodin", name: s("p13_name"), line: s("p13_short"), devices: s("p13_devices"),
            links: [
                code("https://github.com/JCTec/musee-rodin-companion-ios", "iOS"),
                code("https://github.com/JCTec/musee-rodin-companion-android", "Android"),
            ],
        },
        {
            slug: "spruegen", name: s("p17_name"), line: s("p17_short"), devices: s("p17_devices"),
            links: [
                code("https://github.com/JCTec/spruegen"),
            ],
        },
        {
            slug: "icalendarkit", name: s("p3_name"), line: s("p3_short"), devices: s("p3_devices"),
            links: [
                code("https://github.com/swift-calendar/icalendarkit"),
            ],
        },
        {
            slug: "this-site", name: s("p9_name"), line: s("p9_short"), devices: s("p9_devices"),
            links: [
                code("https://github.com/JCTec/jc-root.xyz"),
            ],
        },
    ];
}
