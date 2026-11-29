import math
import random

random.seed(42)

movies = [
    {
        'id': 'a1000000-0000-0000-0000-000000000001',
        'external_id': 'tmdb_movie_27205',
        'media_type': 'movie',
        'title': 'Inception',
        'overview': 'Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets, is offered a chance to regain his old life.',
        'genres': ['Sci-Fi', 'Action', 'Thriller'],
        'release_year': 2010,
        'poster_url': 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/s3TBrRGB1iav7gFOCNx3H31MoES.jpg',
        'runtime_mins': 148,
        'languages': ['en', 'ja', 'fr'],
        'rating_avg': 8.8,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000002',
        'external_id': 'tmdb_movie_157336',
        'media_type': 'movie',
        'title': 'Interstellar',
        'overview': 'The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel.',
        'genres': ['Sci-Fi', 'Drama', 'Adventure'],
        'release_year': 2014,
        'poster_url': 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/xJHokMbljvjADYdit5fK5VQsXEG.jpg',
        'runtime_mins': 169,
        'languages': ['en'],
        'rating_avg': 8.7,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000003',
        'external_id': 'tmdb_movie_155',
        'media_type': 'movie',
        'title': 'The Dark Knight',
        'overview': 'Batman raises the stakes in his war on crime. With the help of Lt. Jim Gordon and District Attorney Harvey Dent, Batman sets out to dismantle the remaining criminal organizations.',
        'genres': ['Action', 'Crime', 'Drama'],
        'release_year': 2008,
        'poster_url': 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg',
        'runtime_mins': 152,
        'languages': ['en'],
        'rating_avg': 9.0,
        'cluster': 'crime_dark'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000004',
        'external_id': 'tmdb_movie_438631',
        'media_type': 'movie',
        'title': 'Dune',
        'overview': 'Paul Atreides, a brilliant and gifted young man born into a great destiny beyond his understanding, must travel to the most dangerous planet in the universe.',
        'genres': ['Sci-Fi', 'Adventure'],
        'release_year': 2021,
        'poster_url': 'https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/jYL23WjT7gB4vU1Lh0Wz8dYgJ5s.jpg',
        'runtime_mins': 155,
        'languages': ['en'],
        'rating_avg': 8.1,
        'cluster': 'scifi_epic'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000005',
        'external_id': 'tmdb_movie_335984',
        'media_type': 'movie',
        'title': 'Blade Runner 2049',
        'overview': 'Thirty years after the events of the first film, a new Blade Runner, LAPD Officer K, unearths a long-buried secret that has the potential to plunge what is left of society into chaos.',
        'genres': ['Sci-Fi', 'Mystery', 'Drama'],
        'release_year': 2017,
        'poster_url': 'https://image.tmdb.org/t/p/w500/gajva2L0rPYkEWjzgFlBXCAVBE5.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/ilRyFTABV3vW3m4v4vG0Kx2P4QY.jpg',
        'runtime_mins': 164,
        'languages': ['en'],
        'rating_avg': 8.0,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000006',
        'external_id': 'tmdb_movie_496243',
        'media_type': 'movie',
        'title': 'Parasite',
        'overview': 'All unemployed, Ki-taeks family takes peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.',
        'genres': ['Comedy', 'Thriller', 'Drama'],
        'release_year': 2019,
        'poster_url': 'https://image.tmdb.org/t/p/w500/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg',
        'runtime_mins': 132,
        'languages': ['ko', 'en'],
        'rating_avg': 8.5,
        'cluster': 'drama_social'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000007',
        'external_id': 'tmdb_movie_129',
        'media_type': 'movie',
        'title': 'Spirited Away',
        'overview': 'A young girl, Chihiro, becomes trapped in a strange new world of spirits. When her parents undergo a mysterious transformation, she must call upon the courage she never knew she had.',
        'genres': ['Animation', 'Family', 'Fantasy'],
        'release_year': 2001,
        'poster_url': 'https://image.tmdb.org/t/p/w500/393mhKRPWAxG4JJnjq17cZff77b.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/Ab8mkHmkYADjU7wQiOkia99GQI.jpg',
        'runtime_mins': 125,
        'languages': ['ja'],
        'rating_avg': 8.5,
        'cluster': 'animation_fantasy'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000008',
        'external_id': 'tmdb_movie_872585',
        'media_type': 'movie',
        'title': 'Oppenheimer',
        'overview': 'The story of J. Robert Oppenheimers role in the development of the atomic bomb during World War II.',
        'genres': ['Drama', 'History', 'Biography'],
        'release_year': 2023,
        'poster_url': 'https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/fm6K9vYgn3a669e2z4v7Bsh.jpg',
        'runtime_mins': 180,
        'languages': ['en', 'de'],
        'rating_avg': 8.3,
        'cluster': 'drama_history'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000009',
        'external_id': 'tmdb_movie_569094',
        'media_type': 'movie',
        'title': 'Spider-Man: Across the Spider-Verse',
        'overview': 'Miles Morales catapults across the Multiverse, where he encounters a team of Spider-People charged with protecting its very existence.',
        'genres': ['Animation', 'Action', 'Adventure', 'Sci-Fi'],
        'release_year': 2023,
        'poster_url': 'https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/4HodYYKEIsGOdinkGi2Ucz6X9i0.jpg',
        'runtime_mins': 140,
        'languages': ['en', 'es'],
        'rating_avg': 8.4,
        'cluster': 'animation_fantasy'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000010',
        'external_id': 'tmdb_series_115036',
        'media_type': 'series',
        'title': 'Severance',
        'overview': 'Mark leads a team of office workers whose memories have been surgically divided between their work and personal lives.',
        'genres': ['Sci-Fi', 'Thriller', 'Mystery'],
        'release_year': 2022,
        'poster_url': 'https://image.tmdb.org/t/p/w500/m0QsmWfPqP43P6hKk1k24F8x.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/9faGSFi5jam6pDhAzLuz2NmNG9l.jpg',
        'runtime_mins': 55,
        'languages': ['en'],
        'rating_avg': 8.7,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000011',
        'external_id': 'tmdb_series_94605',
        'media_type': 'series',
        'title': 'Arcane',
        'overview': 'Amid the stark discord of twin cities Piltover and Zaun, two sisters fight on rival sides of a war between magic technologies and incompatible convictions.',
        'genres': ['Animation', 'Sci-Fi', 'Action', 'Fantasy'],
        'release_year': 2021,
        'poster_url': 'https://image.tmdb.org/t/p/w500/fqldf2t8ztc9aiwn397dm3oqm.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/q8eejuyEZPtJezcq9b8VqL10V4.jpg',
        'runtime_mins': 42,
        'languages': ['en'],
        'rating_avg': 9.0,
        'cluster': 'animation_fantasy'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000012',
        'external_id': 'tmdb_series_66732',
        'media_type': 'series',
        'title': 'Stranger Things',
        'overview': 'When a young boy vanishes, a small town uncovers a mystery involving secret experiments, terrifying supernatural forces and one strange little girl.',
        'genres': ['Sci-Fi', 'Drama', 'Mystery'],
        'release_year': 2016,
        'poster_url': 'https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMGskD.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/56v2KjUmLeLo5aEz097yNIXoc77.jpg',
        'runtime_mins': 50,
        'languages': ['en'],
        'rating_avg': 8.6,
        'cluster': 'scifi_epic'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000013',
        'external_id': 'tmdb_series_1396',
        'media_type': 'series',
        'title': 'Breaking Bad',
        'overview': 'A high school chemistry teacher diagnosed with inoperable lung cancer turns to manufacturing and selling methamphetamine in order to secure his familys future.',
        'genres': ['Crime', 'Drama', 'Thriller'],
        'release_year': 2008,
        'poster_url': 'https://image.tmdb.org/t/p/w500/ggFHVNu6YYI5L9pCfOacjizRGt.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/tsRy63Mu5cu8etL1X7ZLyf7UP1M.jpg',
        'runtime_mins': 49,
        'languages': ['en', 'es'],
        'rating_avg': 9.5,
        'cluster': 'crime_dark'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000014',
        'external_id': 'tmdb_movie_603',
        'media_type': 'movie',
        'title': 'The Matrix',
        'overview': 'Set in the 22nd century, The Matrix tells the story of a computer hacker who joins a group of underground insurgents fighting the vast and powerful computers who now rule the earth.',
        'genres': ['Action', 'Sci-Fi'],
        'release_year': 1999,
        'poster_url': 'https://image.tmdb.org/t/p/w500/f89U3ADr1oiB1s9GkdPOEpXUk5H.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/7c9UVPPiTPltouxShY9f0uTz88k.jpg',
        'runtime_mins': 136,
        'languages': ['en'],
        'rating_avg': 8.7,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000015',
        'external_id': 'tmdb_movie_244786',
        'media_type': 'movie',
        'title': 'Whiplash',
        'overview': 'Under the direction of a ruthless instructor, a talented young drummer begins to pursue perfection at any cost, pushing him to the brink of his ability and his sanity.',
        'genres': ['Drama', 'Music'],
        'release_year': 2014,
        'poster_url': 'https://image.tmdb.org/t/p/w500/7fn624j5lj3xTme2SgiLCeuedmO.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/6bbZ6Xvyvgf6zgQY8x0wZ11o3A.jpg',
        'runtime_mins': 107,
        'languages': ['en'],
        'rating_avg': 8.4,
        'cluster': 'drama_social'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000016',
        'external_id': 'tmdb_movie_545611',
        'media_type': 'movie',
        'title': 'Everything Everywhere All at Once',
        'overview': 'An aging Chinese immigrant is swept up in an insane adventure, where she alone can save what is important to her by connecting with the lives she could have led in other universes.',
        'genres': ['Action', 'Adventure', 'Sci-Fi'],
        'release_year': 2022,
        'poster_url': 'https://image.tmdb.org/t/p/w500/w3LxiVYPqDYolvLsvvl8rZZevNu.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/fOy2Jurz9laralFPZVCZhnnbQ7S.jpg',
        'runtime_mins': 139,
        'languages': ['en', 'zh', 'yue'],
        'rating_avg': 8.0,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000017',
        'external_id': 'tmdb_movie_98',
        'media_type': 'movie',
        'title': 'Gladiator',
        'overview': 'In the year 180, the death of emperor Marcus Aurelius throws the Roman Empire into turmoil. Maximus is one of the Roman armys most capable generals, betrayed by Commodus.',
        'genres': ['Action', 'Drama', 'Adventure'],
        'release_year': 2000,
        'poster_url': 'https://image.tmdb.org/t/p/w500/ty8TGRuvJLPUmAR1H1nRIsgwvim.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/Ar7sFj4j8m5Z8cWj5Ff5wE3bQ1.jpg',
        'runtime_mins': 155,
        'languages': ['en'],
        'rating_avg': 8.5,
        'cluster': 'drama_history'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000018',
        'external_id': 'tmdb_movie_680',
        'media_type': 'movie',
        'title': 'Pulp Fiction',
        'overview': 'A burger-loving hit man, his philosophical partner, a drug-addled gangster moll and a washed-up boxer converge in four tales of violence and redemption.',
        'genres': ['Crime', 'Thriller'],
        'release_year': 1994,
        'poster_url': 'https://image.tmdb.org/t/p/w500/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/suaEOtk1916guMe7qUmVq0Vp9I.jpg',
        'runtime_mins': 154,
        'languages': ['en', 'es', 'fr'],
        'rating_avg': 8.9,
        'cluster': 'crime_dark'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000019',
        'external_id': 'tmdb_movie_1124',
        'media_type': 'movie',
        'title': 'The Prestige',
        'overview': 'A mysterious story of two magicians whose intense rivalry leads them on a life-long battle for supremacy -- full of obsession, deceit and jealousy with dangerous and deadly consequences.',
        'genres': ['Drama', 'Mystery', 'Sci-Fi'],
        'release_year': 2006,
        'poster_url': 'https://image.tmdb.org/t/p/w500/bdN3gEY4V7jN9O4A2D40G33J0k.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/qQ3b8k4tG3F5J7m1jGzQ.jpg',
        'runtime_mins': 130,
        'languages': ['en'],
        'rating_avg': 8.5,
        'cluster': 'scifi_mind'
    },
    {
        'id': 'a1000000-0000-0000-0000-000000000020',
        'external_id': 'tmdb_movie_329865',
        'media_type': 'movie',
        'title': 'Arrival',
        'overview': 'Taking place after alien crafts land around the world, an expert linguist is recruited by the military to determine whether they come in peace or are a threat.',
        'genres': ['Sci-Fi', 'Mystery', 'Drama'],
        'release_year': 2016,
        'poster_url': 'https://image.tmdb.org/t/p/w500/x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg',
        'backdrop_url': 'https://image.tmdb.org/t/p/original/yIZ1xendyqKvY37DCYiPPXtAGx.jpg',
        'runtime_mins': 116,
        'languages': ['en', 'zh', 'ru'],
        'rating_avg': 7.9,
        'cluster': 'scifi_mind'
    }
]

cluster_seeds = {
    'scifi_mind': 101,
    'scifi_epic': 202,
    'crime_dark': 303,
    'animation_fantasy': 404,
    'drama_social': 505,
    'drama_history': 606
}

def generate_embedding(cluster_name, item_seed):
    rng = random.Random(cluster_seeds[cluster_name] + item_seed)
    raw = [rng.gauss(0, 1.0) for _ in range(384)]
    norm = math.sqrt(sum(x*x for x in raw))
    return [round(x / norm, 6) for x in raw]

sql_statements = [
    '-- VelCine Deterministic Seed Data (20 Realistic Movies & Series with 384-dim Embeddings)',
    '-- Seed file: supabase/seed.sql'
]

for i, m in enumerate(movies):
    emb = generate_embedding(m['cluster'], i * 17)
    emb_str = '[' + ','.join(f'{x:.6f}' for x in emb) + ']'
    genres_array = "ARRAY[" + ", ".join(f"'{g}'" for g in m['genres']) + "]::TEXT[]"
    langs_array = "ARRAY[" + ", ".join(f"'{l}'" for l in m['languages']) + "]::TEXT[]"
    title_esc = m['title'].replace("'", "''")
    overview_esc = m['overview'].replace("'", "''")
    
    stmt = (
        "INSERT INTO public.catalog_items (\n"
        "  id, external_id, media_type, title, overview, genres, release_year,\n"
        "  poster_url, backdrop_url, runtime_mins, languages, rating_avg, embedding\n"
        ") VALUES (\n"
        f"  '{m['id']}', '{m['external_id']}', '{m['media_type']}', '{title_esc}', '{overview_esc}',\n"
        f"  {genres_array}, {m['release_year']}, '{m['poster_url']}', '{m['backdrop_url']}',\n"
        f"  {m['runtime_mins']}, {langs_array}, {m['rating_avg']}, '{emb_str}'\n"
        ") ON CONFLICT (external_id) DO UPDATE SET\n"
        "  title = EXCLUDED.title,\n"
        "  overview = EXCLUDED.overview,\n"
        "  embedding = EXCLUDED.embedding,\n"
        "  updated_at = clock_timestamp();"
    )
    sql_statements.append(stmt)

with open('supabase/seed.sql', 'w', encoding='utf-8') as f:
    f.write('\n\n'.join(sql_statements) + '\n')

print(f"Generated supabase/seed.sql successfully with {len(movies)} items.")
