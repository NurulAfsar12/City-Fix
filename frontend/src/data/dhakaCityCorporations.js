// Simplified Dhaka city corporation boundaries for map display.
// Coordinates are approximate coverage outlines for DNCC/DSCC selection.
export const DHAKA_CITY_CORPORATIONS = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        id: "dncc",
        name: "Dhaka North City Corporation",
        shortName: "DNCC",
        slug: "dhaka-north-city-corporation",
        color: "#2563eb",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [90.337, 23.800],
            [90.350, 23.820],
            [90.355, 23.845],
            [90.360, 23.870],
            [90.373, 23.892],
            [90.392, 23.905],
            [90.415, 23.910],
            [90.438, 23.903],
            [90.455, 23.888],
            [90.468, 23.865],
            [90.472, 23.842],
            [90.462, 23.820],
            [90.448, 23.804],
            [90.434, 23.792],
            [90.420, 23.782],
            [90.406, 23.774],
            [90.392, 23.768],
            [90.378, 23.770],
            [90.362, 23.776],
            [90.348, 23.786],
            [90.337, 23.800],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "dscc",
        name: "Dhaka South City Corporation",
        shortName: "DSCC",
        slug: "dhaka-south-city-corporation",
        color: "#dc2626",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [90.355, 23.690],
            [90.372, 23.700],
            [90.388, 23.712],
            [90.398, 23.724],
            [90.405, 23.736],
            [90.410, 23.748],
            [90.414, 23.760],
            [90.420, 23.772],
            [90.420, 23.782],
            [90.406, 23.774],
            [90.392, 23.768],
            [90.378, 23.770],
            [90.362, 23.776],
            [90.348, 23.786],
            [90.337, 23.800],
            [90.330, 23.785],
            [90.332, 23.765],
            [90.338, 23.745],
            [90.345, 23.725],
            [90.350, 23.707],
            [90.355, 23.690],
          ],
        ],
      },
    },
  ],
};

export const DHAKA_CENTER = [23.8103, 90.4125];
export const DHAKA_BOUNDS = [
  [23.67, 90.32],
  [23.92, 90.5],
];
