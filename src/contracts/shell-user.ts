/**
 * Uygulama kabuğunun yan menü alt kartı: oturumdaki kişinin KENDİ adı ve doğrulanmış etkin üyeliğinden gelen kısa satır
 * (bölüm kodu + sınıf/rol). Başkasının verisi taşımaz; e-posta ve telefon yoktur; fotoğraf yalnız yetkili uygulama rotasından gelir.
 */
export type ShellStanding = 'GRADE' | 'PREPARATORY' | 'ALUMNI' | 'ACADEMIC' | 'NONE';

/**
 * Gezinmenin kime göre kurulacağı (kart 618 "mentor önce"). `student` ve `mentor` (mezun/akademisyen) telefonda ortada
 * ayırt edici bir düğme görür; `default` (yönetici, doğrulanmamış hesap) eski beş öğeli çubuktur. Sunucu, doğrulanmış
 * etkin üyelikten türetir; yalnız görünüm seçer, yetki vermez.
 */
export type NavAudience = 'student' | 'mentor' | 'default';

export type ShellUser = {
  name: string;
  photoSrc?: string;
  /** Doğrulanmış etkin üyelik yoksa `null`: kartta yalnız ad görünür (veri olmayan satır uydurulmaz). */
  membership: { departmentCode: string; standing: ShellStanding; grade?: number } | null;
};
