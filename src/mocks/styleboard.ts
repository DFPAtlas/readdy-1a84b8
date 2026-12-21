export const styleboardSections = [
  {
    id: 'flowers',
    title: 'Flowers & decor',
    icon: 'ri-flower-line',
    images: [
      {
        id: 'f1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-flowers-1.jpg',
        caption: 'Bridal bouquet',
      },
      {
        id: 'f2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-flowers-2.jpg',
        caption: 'Ceremony arch',
      },
      {
        id: 'f3',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-flowers-3.jpg',
        caption: 'Table centrepiece',
      },
    ],
  },
  {
    id: 'rings',
    title: 'Rings',
    icon: 'ri-heart-2-line',
    images: [
      {
        id: 'r1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-rings-1.jpg',
        caption: 'Bride\'s eternity band',
      },
      {
        id: 'r2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-rings-2.jpg',
        caption: 'Groom\'s classic band',
      },
    ],
  },
  {
    id: 'food',
    title: 'Food & menu',
    icon: 'ri-restaurant-line',
    images: [
      {
        id: 'm1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-food-1.jpg',
        caption: 'Wedding cake',
      },
      {
        id: 'm2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-food-2.jpg',
        caption: 'Starter course',
      },
      {
        id: 'm3',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-food-3.jpg',
        caption: 'Evening food station',
      },
    ],
  },
  {
    id: 'brideAttire',
    title: 'Bride\'s attire',
    icon: 'ri-t-shirt-line',
    images: [
      {
        id: 'b1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-bride-1.jpg',
        caption: 'Wedding dress',
      },
      {
        id: 'b2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-bride-2.jpg',
        caption: 'Cathedral veil',
      },
      {
        id: 'b3',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-bride-3.jpg',
        caption: 'Shoes & accessories',
      },
    ],
  },
  {
    id: 'bridesmaidsAttire',
    title: 'Bridesmaids\' attire',
    icon: 'ri-women-line',
    images: [
      {
        id: 'bm1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-bridesmaids-1.jpg',
        caption: 'Bridesmaids together',
      },
      {
        id: 'bm2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-bridesmaids-2.jpg',
        caption: 'Dress detail',
      },
      {
        id: 'bm3',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-bridesmaids-3.jpg',
        caption: 'Accessories & shoes',
      },
    ],
  },
  {
    id: 'groomAttire',
    title: 'Groom\'s attire',
    icon: 'ri-men-line',
    images: [
      {
        id: 'g1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-groom-1.jpg',
        caption: 'Three-piece suit',
      },
      {
        id: 'g2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-groom-2.jpg',
        caption: 'Shoes & accessories',
      },
    ],
  },
  {
    id: 'groomsmenAttire',
    title: 'Groomsmen attire',
    icon: 'ri-team-line',
    images: [
      {
        id: 'gm1',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-groomsmen-1.jpg',
        caption: 'Groomsmen together',
      },
      {
        id: 'gm2',
        url: 'https://fbtfomexfcwdwyxwcgot.supabase.co/storage/v1/object/public/public/site/styleboard-groomsmen-2.jpg',
        caption: 'Tie & cufflinks',
      },
    ],
  },
];

export const getDefaultImages = () => styleboardSections.map((s) => ({
  ...s,
  images: [...s.images],
}));