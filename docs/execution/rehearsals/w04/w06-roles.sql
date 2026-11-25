UPDATE juara_players p SET primary_role=(ARRAY['GK','RCB','LCB','RB','LB','CDM','RCM','LCM','RW','LW','ST'])[1+((p.source_row-3)%11)]
WHERE p.source_player_id LIKE 'W06-%' AND p.source_player_id NOT IN ('W06-NULL','W06-UNK');
