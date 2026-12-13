/* YAMO — Page d'accueil : aperçu animé, menu mobile, année */
(function () {
  'use strict';
  var I = window.YAMO_ICONS || {};

  var phone = document.getElementById('hero-phone');
  if (phone) {
    phone.innerHTML = '<div class="swipe-card" style="background-image:url(\'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&h=1200&q=80\');"></div>'
      + '<div class="swipe-shade"></div>'
      + '<div class="swipe-info"><h3>Awa, 26 <span style="width:15px;height:15px;display:inline-block;">' + (I.verified || '') + '</span></h3>'
      + '<p>Abidjan · à 3 km</p><div class="swipe-tags"><span>Voyage</span><span>Cuisine</span><span>Musique</span></div></div>'
      + '<div class="swipe-actions"><button aria-label="Passer"><span style="color:#6d7286;display:grid;">' + (I.x || '') + '</span></button>'
      + '<button aria-label="Super Like"><span style="color:#0ea5e9;display:grid;">' + (I.star || '') + '</span></button>'
      + '<button aria-label="J’aime"><span style="color:#E88D91;display:grid;">' + (I.heart || '') + '</span></button></div>';
  }

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  var burger = document.getElementById('burger');
  var menu = document.getElementById('mobile-menu');
  if (burger && menu) {
    burger.addEventListener('click', function () { menu.classList.toggle('hidden'); });
    Array.prototype.forEach.call(menu.querySelectorAll('a'), function (a) {
      a.addEventListener('click', function () { menu.classList.add('hidden'); });
    });
  }
})();
