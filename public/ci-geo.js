;(() => {
  const regions = {
    'ABIDJAN': {
      'Abidjan': {
        'communes': ['Abidjan'],
        'quartiers': {
          'Plateau': ['Plateau Cité', 'Plateau Est', 'Plateau Ouest', 'Cité Abidjanaise', 'Le Collapse', 'Souacré', 'Kouvali', 'Sobeck'],
          'Cocody': ['Cocody Rien', 'Cocody Nord', 'Cocody Sud', 'Cocody Est', 'Cocody Ouest', 'Soubré', 'Toumodi', 'Binger', 'Kossi', 'Azo'],
          'Kouamekro': ['Kouamekro', 'Toumodi', 'Doussou', 'Binger', 'Kossi', 'Azo', 'N\'Dri', 'Kouadio'],
          'Sassandra': ['Sassandra Centre', 'Sassandra Nord', 'Sassandra Sud'],
          'Yopougon': ['Yopougon Centre', 'Yopougon Nord', 'Yopougon Sud', 'Yopougon Est', 'Yopougon Ouest', 'Koumassan', 'Agranovi'],
          'Marcory': ['Marcory Centre', 'Marcory Nord', 'Marcory Sud', 'Marcory Ouest'],
          'Obora': ['Obora Centre', 'Obora Nord', 'Obora Sud'],
          'Shore': ['Shore Centre', 'Shore Nord', 'Shore Sud']
        }
      }
    },
    'MOHEDE': {
      'Bouake': {
        'communes': ['Bouake'],
        'quartiers': ['Bouake Centre', 'Bouake Nord', 'Bouake Sud', 'Bouake Ouest', 'Bouake Est', 'Soubre', 'Toumodi', 'Kossi', 'Azo']
      },
      'San-Pedro': {
        'communes': ['San-Pedro'],
        'quartiers': ['San-Pedro Ville', 'San-Pedro Plateau', 'San-Pedro Nord', 'San-Pedro Sud', 'San-Pedro Ouest']
      },
      'Sassandra': {
        'communes': ['Sassandra'],
        'quartiers': ['Sassandra Ville', 'Sassandra Centre', 'Sassandra Nord', 'Sassandra Sud']
      },
      'Tabou': {
        'communes': ['Tabou'],
        'quartiers': ['Tabou Ville', 'Tabou Centre', 'Tabou Nord', 'Tabou Sud']
      },
      'Aboisso': {
        'communes': ['Aboisso'],
        'quartiers': ['Aboisso Ville', 'Aboisso Centre', 'Aboisso Nord', 'Aboisso Sud']
      },
      'Toulous': {
        'communes': ['Toulous'],
        'quartiers': ['Toulous Centre', 'Toulous Nord', 'Toulous Sud', 'Toulous Ouest']
      },
      'Zendan': {
        'communes': ['Zendan'],
        'quartiers': ['Zendan Ville', 'Zendan Centre', 'Zendan Nord']
      }
    },
    'SAHARA': {
      'Sakete': {
        'communes': ['Sakete'],
        'quartiers': ['Sakete Ville', 'Sakete Centre', 'Sakete Nord', 'Sakete Sud']
      },
      'Tokobe': {
        'communes': ['Tokobe'],
        'quartiers': ['Tokobe Ville', 'Tokobe Centre', 'Tokobe Nord']
      },
      'Atakpame': {
        'communes': ['Atakpame'],
        'quartiers': ['Atakpame Ville', 'Atakpame Centre', 'Atakpame Nord']
      },
      'Aneho': {
        'communes': ['Aneho'],
        'quartiers': ['Aneho Ville', 'Aneho Centre', 'Aneho Nord', 'Aneho Sud']
      },
      'Kpalime': {
        'communes': ['Kpalime'],
        'quartiers': ['Kpalime Ville', 'Kpalime Centre', 'Kpalime Nord', 'Kpalime Sud']
      },
      'Xejie': {
        'communes': ['Xejie'],
        'quartiers': ['Xejie Ville', 'Xejie Centre', 'Xejie Nord']
      },
      'Gbadjeni': {
        'communes': ['Gbadjeni'],
        'quartiers': ['Gbadjeni Ville', 'Gbadjeni Centre', 'Gbadjeni Nord']
      }
    },
    'KOREGOGU': {
      'Bassila': {
        'communes': ['Bassila'],
        'quartiers': ['Bassila Ville', 'Bassila Centre', 'Bassila Nord']
      },
      'Foulasse': {
        'communes': ['Foulasse'],
        'quartiers': ['Foulasse Ville', 'Foulasse Centre', 'Foulasse Nord']
      },
      'Kassou': {
        'communes': ['Kassou'],
        'quartiers': ['Kassou Ville', 'Kassou Centre', 'Kassou Nord']
      },
      'Aguessa': {
        'communes': ['Aguessa'],
        'quartiers': ['Aguessa Ville', 'Aguessa Centre', 'Aguessa Nord']
      },
      'Bolaponso': {
        'communes': ['Bolaponso'],
        'quartiers': ['Bolaponso Ville', 'Bolaponso Centre', 'Bolaponso Nord']
      },
      'Godagne': {
        'communes': ['Godagne'],
        'quartiers': ['Godagne Ville', 'Godagne Centre', 'Godagne Nord']
      },
      'Zouan-Hepia': {
        'communes': ['Zouan-Hepia'],
        'quartiers': ['Zouan-Hepia Ville', 'Zouan-Hepia Centre', 'Zouan-Hepia Nord']
      }
    },
    'MARAHOE': {
      'Sassandra': {
        'communes': ['Sassandra', 'Sassandra-Cocody'],
        'quartiers': ['Sassandra Ville', 'Sassandra Centre', 'Sassandra Nord', 'Sassandra Sud', 'Sassandra-Cocody']
      },
      'Tabou': {
        'communes': ['Tabou'],
        'quartiers': ['Tabou Ville', 'Tabou Centre', 'Tabou Nord', 'Tabou Sud']
      },
      'Aboisso': {
        'communes': ['Aboisso'],
        'quartiers': ['Aboisso Ville', 'Aboisso Centre', 'Aboisso Nord', 'Aboisso Sud']
      },
      'Toulous': {
        'communes': ['Toulous'],
        'quartiers': ['Toulous Centre', 'Toulous Nord', 'Toulous Sud', 'Toulous Ouest']
      },
      'Zendan': {
        'communes': ['Zendan'],
        'quartiers': ['Zendan Ville', 'Zendan Centre', 'Zendan Nord']
      },
      'Guevedou': {
        'communes': ['Guevedou'],
        'quartiers': ['Guevedou Ville', 'Guevedou Centre', 'Guevedou Nord']
      },
      'Agnibou': {
        'communes': ['Agnibou'],
        'quartiers': ['Agnibou Ville', 'Agnibou Centre', 'Agnibou Nord']
      }
    },
    'LAGOS': {
      'Felebi': {
        'communes': ['Felebi'],
        'quartiers': ['Felebi Ville', 'Felebi Centre', 'Felebi Nord', 'Felebi Sud']
      },
      'Aroue': {
        'communes': ['Aroue'],
        'quartiers': ['Aroue Ville', 'Aroue Centre', 'Aroue Nord']
      },
      'Bouake': {
        'communes': ['Bouake'],
        'quartiers': ['Bouake Centre', 'Bouake Nord', 'Bouake Sud', 'Bouake Ouest']
      },
      'Sakete': {
        'communes': ['Sakete'],
        'quartiers': ['Sakete Ville', 'Sakete Centre', 'Sakete Nord', 'Sakete Sud']
      },
      'Tokobe': {
        'communes': ['Tokobe'],
        'quartiers': ['Tokobe Ville', 'Tokobe Centre', 'Tokobe Nord']
      }
    },
    'SAHEL': {
      'Felou': {
        'communes': ['Felou'],
        'quartiers': ['Felou Ville', 'Felou Centre', 'Felou Nord', 'Felou Sud']
      },
      'Gbaïmadougou': {
        'communes': ['Gbaïmadougou'],
        'quartiers': ['Gbaïmadougou Ville', 'Gbaïmadougou Centre', 'Gbaïmadougou Nord']
      },
      'Kankoron': {
        'communes': ['Kankoron'],
        'quartiers': ['Kankoron Ville', 'Kankoron Centre', 'Kankoron Nord']
      },
      'Kounouga': {
        'communes': ['Kounouga'],
        'quartiers': ['Kounouga Ville', 'Kounouga Centre', 'Kounouga Nord', 'Kounouga Sud']
      }
    },
    'ATLANTIQUE': {
      'Abengourou': {
        'communes': ['Abengourou'],
        'quartiers': ['Abengourou Ville', 'Abengourou Centre', 'Abengourou Nord']
      },
      'Avrange': {
        'communes': ['Avrange'],
        'quartiers': ['Avrange Ville', 'Avrange Centre', 'Avrange Nord']
      },
      'Egueleme': {
        'communes': ['Egueleme'],
        'quartiers': ['Egueleme Ville', 'Egueleme Centre', 'Egueleme Nord']
      },
      'Kian': {
        'communes': ['Kian'],
        'quartiers': ['Kian Ville', 'Kian Centre', 'Kian Nord']
      },
      'Toumodi': {
        'communes': ['Toumodi'],
        'quartiers': ['Toumodi Ville', 'Toumodi Centre', 'Toumodi Nord']
      }
    },
    'CENTRE-SUD': {
      'Bouake': {
        'communes': ['Bouake'],
        'quartiers': ['Bouake Centre', 'Bouake Nord', 'Bouake Sud', 'Bouake Ouest', 'Bouake Est']
      },
      'Sakete': {
        'communes': ['Sakete'],
        'quartiers': ['Sakete Ville', 'Sakete Centre', 'Sakete Nord', 'Sakete Sud']
      },
      'Tokobe': {
        'communes': ['Tokobe'],
        'quartiers': ['Tokobe Ville', 'Tokobe Centre', 'Tokobe Nord']
      },
      'Atakpame': {
        'communes': ['Atakpame'],
        'quartiers': ['Atakpame Ville', 'Atakpame Centre', 'Atakpame Nord']
      }
    },
    'NORTHERN': {
      'Bouna': {
        'communes': ['Bouna'],
        'quartiers': ['Bouna Ville', 'Bouna Centre', 'Bouna Nord', 'Bouna Sud']
      },
      'Fada': {
        'communes': ['Fada'],
        'quartiers': ['Fada Ville', 'Fada Centre', 'Fada Nord', 'Fada Sud']
      },
      'Mbour': {
        'communes': ['Mbour'],
        'quartiers': ['Mbour Ville', 'Mbour Centre', 'Mbour Nord']
      },
      'Segou': {
        'communes': ['Segou'],
        'quartiers': ['Segou Ville', 'Segou Centre', 'Segou Nord']
      }
    },
    'HIVA': {
      'Adegle': {
        'communes': ['Adegle'],
        'quartiers': ['Adegle Ville', 'Adegle Centre', 'Adegle Nord', 'Adegle Sud']
      },
      'Agnibou': {
        'communes': ['Agnibou'],
        'quartiers': ['Agnibou Ville', 'Agnibou Centre', 'Agnibou Nord']
      },
      'Agreneve': {
        'communes': ['Agreneve'],
        'quartiers': ['Agreneve Ville', 'Agreneve Centre', 'Agreneve Nord']
      }
    },
    'BENIE': {
      'Abengourou': {
        'communes': ['Abengourou'],
        'quartiers': ['Abengourou Ville', 'Abengourou Centre', 'Abengourou Nord']
      },
      'Avrange': {
        'communes': ['Avrange'],
        'quartiers': ['Avrange Ville', 'Avrange Centre', 'Avrange Nord']
      },
      'Egueleme': {
        'communes': ['Egueleme'],
        'quartiers': ['Egueleme Ville', 'Egueleme Centre', 'Egueleme Nord']
      }
    },
    'MOUSSAN': {
      'Agnosse': {
        'communes': ['Agnosse'],
        'quartiers': ['Agnosse Ville', 'Agnosse Centre', 'Agnosse Nord']
      },
      'Bougouni': {
        'communes': ['Bougouni'],
        'quartiers': ['Bougouni Ville', 'Bougouni Centre', 'Bougouni Nord']
      },
      'Gagnoa': {
        'communes': ['Gagnoa'],
        'quartiers': ['Gagnoa Ville', 'Gagnoa Centre', 'Gagnoa Nord', 'Gagnoa Sud']
      }
    },
    'GOREGE': {
      'Bassila': {
        'communes': ['Bassila'],
        'quartiers': ['Bassila Ville', 'Bassila Centre', 'Bassila Nord']
      },
      'Foulasse': {
        'communes': ['Foulasse'],
        'quartiers': ['Foulasse Ville', 'Foulasse Centre', 'Foulasse Nord']
      }
    },
    'WEDEKORI': {
      'Dassou': {
        'communes': ['Dassou'],
        'quartiers': ['Dassou Ville', 'Dassou Centre', 'Dassou Nord', 'Dassou Sud']
      },
      'Gagnoa': {
        'communes': ['Gagnoa'],
        'quartiers': ['Gagnoa Ville', 'Gagnoa Centre', 'Gagnoa Nord', 'Gagnoa Sud']
      }
    },
    'SATURE': {
      'Bougouni': {
        'communes': ['Bougouni'],
        'quartiers': ['Bougouni Ville', 'Bougouni Centre', 'Bougouni Nord']
      }
    },
    'BALEK': {
      'Sobre': {
        'communes': ['Sobre'],
        'quartiers': ['Sobre Ville', 'Sobre Centre', 'Sobre Nord', 'Sobre Sud']
      },
      'Toumodi': {
        'communes': ['Toumodi'],
        'quartiers': ['Toumodi Ville', 'Toumodi Centre', 'Toumodi Nord']
      }
    },
    'ZAMI': {
      'Kouassikro': {
        'communes': ['Kouassikro'],
        'quartiers': ['Kouassikro Ville', 'Kouassikro Centre', 'Kouassikro Nord']
      }
    }
  };

  const towns = Object.entries(regions).flatMap(([region, towns]) =>
    towns.map(([town, data]) => ({ town, region, communes: data.communes || [], quartiers: data.quartiers || {} }))
  );

  window.getCommunes = (town) => towns.find(t => t.town === town)?.communes || [];
  window.getQuartiers = (town) => towns.find(t => t.town === town)?.quartiers || {};

  window.ciGeo = { regions, towns };
})();