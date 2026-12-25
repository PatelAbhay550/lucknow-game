[out:json][timeout:170];
(
  way["leisure"~"^(park|garden|golf_course|pitch|recreation_ground)$"](26.823,80.875,26.888,80.985);
  relation["leisure"~"^(park|garden|golf_course)$"](26.823,80.875,26.888,80.985);
  way["landuse"~"^(grass|forest|recreation_ground|cemetery|meadow)$"](26.823,80.875,26.888,80.985);
  relation["landuse"~"^(grass|forest|recreation_ground|cemetery)$"](26.823,80.875,26.888,80.985);
);
out geom;
