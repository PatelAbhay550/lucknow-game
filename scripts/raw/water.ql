[out:json][timeout:170];
(
  way["natural"="water"](26.823,80.875,26.888,80.985);
  relation["natural"="water"](26.823,80.875,26.888,80.985);
  way["waterway"~"^(river|canal|stream)$"](26.823,80.875,26.888,80.985);
);
out geom;
