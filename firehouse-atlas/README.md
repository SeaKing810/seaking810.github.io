# NYC Firehouse Atlas

[Open the interactive map](https://seaking810.github.io/firehouse-atlas/) · [Explore Engine 163 and Ladder 83](https://seaking810.github.io/firehouse-atlas/atlas.html#house/bin-5010816) · [Alternate live demo](https://nyc-firehouse-atlas-2025.seanmckenna810.chatgpt.site/atlas.html)

## Why I built it

At the fire academy, I could memorize a company number and still have trouble placing it on a map. To figure out where a house was, which other companies shared its quarters, how it fit into the battalion and division, and how busy it was, my classmates and I would jump between three or four sources.

I built the atlas so someone in my squad could tap a firehouse and answer those questions on a phone. When I shared it with classmates, they told me that seeing the house numbers and boundaries together saved them the back-and-forth between sources.

[![Citywide view with color-coded firehouses, division outlines, and the searchable directory](citywide.jpg)](https://seaking810.github.io/firehouse-atlas/)

## Try it with a Staten Island house

Search for **E163** and select **Engine 163 / Ladder 83** at 875 Jewett Avenue. Both companies share an address in Battalion 22, Division 8. Their 2025 figures tell different stories.

| Company | Total runs | Fire responses | All-hands or higher |
| --- | ---: | ---: | ---: |
| Engine 163 | 2,474 | 306 | 46 |
| Ladder 83 | 1,608 | 271 | 50 |

The engine had more total runs. The ladder responded to four more all-hands or higher incidents. That distinction is why the atlas lets you change the activity metric. Select **+ Compare house** at 2 to 10 locations, then tap **Compare** to see each company’s runs, fires and all-hands or higher responses for the selected year.

## Find a house by nickname

Search **Westerleigh Wolfpack** to see Ladder 83’s activity, or **Covering the Corners** for Engine 163 at the same address. Try **Ten House** for a shared name. Open a house to see all its names and expand **Nickname sources** to check the references.

The atlas includes local names for 214 firehouses and the Fire Academy. Company labels distinguish units at shared quarters. Historical and community-reported names carry separate labels where known. Nine marine and command sites have no verified nickname in this edition.

Names come from [NYC Fire Wire](https://nycfirewire.net/firehouse-profile/), the [Fire Bell Club of New York](https://firebellclub.org/nick-names/), company histories and photographs. Nicknames can change over time. Both activity years use the same directory.

## View the patches

Open **Engine 163 / Ladder 83** for a shared patch, or search **Blue Thunder** to see separate designs for Engine 160 and Rescue 5. Tap a thumbnail to enlarge it and follow its source link.

The atlas links 236 images across 219 locations, including every location with a nickname. These are examples from public collections. Some designs are historical. The repository stores image links and credits. Photos load from their hosts when you open a house and may be unavailable offline. The directory and nicknames work independently of those hosts.

## See the building

Select a house on the map or in the directory. Tap its photo to enlarge it, then use the credit link to open the photographer’s page. Try [Engine 163 and Ladder 83](https://seaking810.github.io/firehouse-atlas/atlas.html#house/bin-5010816) or [Rescue 2](https://seaking810.github.io/firehouse-atlas/atlas.html#house/bin-3421359).

All 224 directory locations have a linked view. The three seasonal marine locations show their docks or marina. Photo dates are separate from the activity year. Earlier views can show different signs, equipment or company assignments. The atlas requests the selected location’s photo from its source. The map and directory still work if the photo host goes offline.

Photo sources include [jag9889 on Flickr](https://www.flickr.com/photos/jag9889/), Wikimedia Commons contributors and local collections. The repository contains credits and URLs. Each photographer retains the rights to their work under the terms listed at the source.

## Explore the neighborhood

Tap **Google Street View** below the house photo or in the enlarged viewer to explore the block. On a phone, the thumbnail beside the district controls opens the viewer. The same link appears on volunteer, airport and historic firehouse records.

The atlas uses [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started#street-view-action) with the selected pin’s latitude and longitude. Street View opens in Google Maps when you tap the link. The nearest available panorama may be on a neighboring street, especially at waterfront or restricted sites. Coverage and imagery dates vary.

## How it works

- **One pin per location.** The directory links 224 locations to annual records for 466 units. Multiple companies can attend the same incident. Each pin uses the highest matching unit count for the chosen metric, and the detail panel shows the figures for each company.
- **Geography and assignments.** The map draws administrative company, battalion and division boundaries. A house's geographic area and a unit's command assignment are stored separately because a company can be quartered outside its district. First-due assignments depend on the incident location and dispatch information.
- **Sharing and mobile use.** A link can reopen a specific house, company or alarm box. The comparison panel keeps the count and Compare button visible as you scroll through selected houses. Remove a house with **×** or tap **Clear all** to start over. The results scroll beneath a fixed header.
- **Offline access.** After a complete visit on a supported browser, the service worker caches the directory, street map, district layers and local records. Street View, address lookup, photos, aerial imagery and external run cards require a connection.

## Code and data

The app runs in the browser with HTML, CSS, JavaScript and SVG. The checked-in data is a snapshot. The year selector covers 2024 and 2025, and the map uses the same location directory for both years.

| File | Responsibility |
| --- | --- |
| [app.js](app.js) | Filters, activity metrics, house details and comparisons |
| [map.js](map.js) | Interactive SVG map, street labels, zoom, pan and overlays |
| [geography.js](geography.js) | Geographic lookups and printable battalion box books |
| [explore.js](explore.js) | Search, selected places and shareable links |
| [data.js](data.js) | Firehouses, units, assignment references and annual totals |
| [nicknames.js](nicknames.js) | Names by location, company attributions, alternate spellings and sources |
| [patches.js](patches.js) | House IDs, company labels, thumbnail URLs and source credits |
| [house-photos.js](house-photos.js) | Exterior photos by location, dates, credits, sources and license links |
| [sw.js](sw.js) | Offline assets and navigation fallback |

## Run a local copy

Download the repository ZIP and extract it, or clone the repository. From the repository root, run this command with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local atlas](http://127.0.0.1:8000/firehouse-atlas/). The whole app lives in this folder. Its map and company data are included, and the local server lets the browser load the street file. Local development skips service worker registration so edits show up on refresh.

## Sources and scope

This independent project is for study and orientation. It shows historical company activity and administrative districts. Use official dispatch systems for operational decisions.

The in-app **Data guide** includes source dates, coverage gaps and discrepancies in published totals. The main sources are the [NYC firehouse listing](https://data.cityofnewyork.us/d/hc8x-tcnd), [NYC Planning fire districts](https://www.nyc.gov/content/planning/pages/resources/datasets/fire-battalions-companies-divisions), [Runs and Workers annual tables](https://www.fdnewyork.com/rnwindex.asp), [physical alarm box inventory](https://data.cityofnewyork.us/d/v57i-gtxb) and [Census TIGER/Line roads](https://www2.census.gov/geo/tiger/TIGER2025/ROADS/). The bundled Barlow Condensed fonts include their [SIL Open Font License](fonts/OFL.txt).
