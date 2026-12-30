export * from './project.models';

export interface ClaudinaryImage{
    url: string,
    context: Context
}

export interface Context{
    caption?: string,  //titolo
    alt?: string,       //descrizione
    position?: string,
    type?: string,
    prev?: string | number,
    bg?: string | boolean | number,
}


export interface Content{
    id: number;
    title: string;
    imageUrl?: string;
    description?: string;
    type: string;
    isGif: boolean;
    position: number;
    prev?: number;
    hasBg?: boolean;
    /** Pagina del leporello in Home, se l'opera è stata scelta dall'app */
    leporello?: number;
}


export interface User{
    imageUrl: string,
    nick: string,
    firstName: string,
    lastName: string,
    description: Description,
    email: Email,
    instagram: Instagram,
    telegram: Telegram,
}


export interface Instagram{
    nick: string,
    link: string,
    icon: string,
}

export interface Email{
    email: string,
    subject: string,
    body: string,
    icon: string,
}

export interface Telegram{
    nick: string,
    link: string,
    icon: string,
}


export interface Description{
    it: string,
    en: string,
}


export interface Sticker{
    imageUrl: string;
    x: number; 
    y: number; 
    rotation: number; 
    fade?: boolean
}


export interface CustomButton{
    id: number;
    label: string;
    /** Tinta della linguetta */
    color: string;
    path: string;
    /** Sezione della pagina a cui scorrere (es. home#collaborations) */
    fragment?: string;
    imageUrl?: string;
    imageSVG?: string;
    imageLoaded?: boolean;
}

export interface Contact{
    name?: string | null | undefined,
    email?: string | null | undefined,
    subject?: string | null | undefined,
    message?: string | null | undefined,
    /** File del francobollo sulla cartolina: il backend lo rimette nell'email */
    stamp?: string,
}