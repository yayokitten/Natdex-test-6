// Factual game data compiled from public Pokemon game mechanics (stats, types, abilities, evolutions).
// Original structure and wording - not copied from any single source.

const TYPES = ["normal","fire","water","electric","grass","ice","fighting","poison","ground","flying","psychic","bug","rock","ghost","dragon","dark","steel","fairy"];

const TYPE_CHART = {
  normal:   {weak:["fighting"], resist:[], immune:["ghost"]},
  fire:     {weak:["water","ground","rock"], resist:["fire","grass","ice","bug","steel","fairy"], immune:[]},
  water:    {weak:["electric","grass"], resist:["fire","water","ice","steel"], immune:[]},
  electric: {weak:["ground"], resist:["electric","flying","steel"], immune:[]},
  grass:    {weak:["fire","ice","poison","flying","bug"], resist:["water","electric","grass","ground"], immune:[]},
  ice:      {weak:["fire","fighting","rock","steel"], resist:["ice"], immune:[]},
  fighting: {weak:["flying","psychic","fairy"], resist:["bug","rock","dark"], immune:[]},
  poison:   {weak:["ground","psychic"], resist:["grass","fighting","poison","bug","fairy"], immune:[]},
  ground:   {weak:["water","grass","ice"], resist:["poison","rock"], immune:["electric"]},
  flying:   {weak:["electric","ice","rock"], resist:["grass","fighting","bug"], immune:["ground"]},
  psychic:  {weak:["bug","ghost","dark"], resist:["fighting","psychic"], immune:[]},
  bug:      {weak:["fire","flying","rock"], resist:["grass","fighting","ground"], immune:[]},
  rock:     {weak:["water","grass","fighting","ground","steel"], resist:["normal","fire","poison","flying"], immune:[]},
  ghost:    {weak:["ghost","dark"], resist:["poison","bug"], immune:["normal","fighting"]},
  dragon:   {weak:["ice","dragon","fairy"], resist:["fire","water","electric","grass"], immune:[]},
  dark:     {weak:["fighting","bug","fairy"], resist:["ghost","dark"], immune:["psychic"]},
  steel:    {weak:["fire","fighting","ground"], resist:["normal","grass","ice","flying","psychic","bug","rock","dragon","steel","fairy"], immune:["poison"]},
  fairy:    {weak:["poison","steel"], resist:["fighting","bug","dark"], immune:["dragon"]}
};

