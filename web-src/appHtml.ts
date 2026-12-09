/* 좌석 선택 화면의 고정 마크업. 왼쪽은 상영관(3D 또는 2D 좌석표), 오른쪽은 예매 정보다.
   hall3d.js 가 id 로 찾아 쓴다. */
export const APP_HTML = `<div id="view3d">
  <canvas id="stage" aria-label="3D 상영관. 드래그로 회전, 휠로 확대, 좌석을 누르면 그 자리 시야로 이동"></canvas>
  <div id="vig"></div>
  <div id="map2d" hidden><div id="map2dIn"></div></div>
  <div id="head" class="tools">
    <button class="vbtn" id="b2d" type="button" aria-pressed="false">2D 좌석표</button>
    <button class="vbtn" id="bAll" type="button">전체 보기</button>
  </div>
  <div class="legend" id="legend">
    <span><i style="background:#b5364a"></i>선택 가능</span>
    <span><i style="background:#ffb347"></i>내가 선택</span>
    <span><i style="background:#3a3643"></i>예매됨</span>
    <span><i style="background:#2f6fd0"></i>장애인석</span>
  </div>
  <div id="toast" role="status"></div>
  <div id="tip"></div>
  <div id="fail">이 브라우저에서는 3D 화면을 띄울 수 없습니다. 2D 좌석표를 쓰거나 WebGL을 지원하는 브라우저에서 열어 주세요.</div>
</div>
<aside id="rail">
  <section class="r-show">
    <div class="r-head">
      <img id="rPoster" alt="" hidden>
      <div><h2 id="movieName"></h2><p id="hallInfo"></p></div>
    </div>
    <p id="liveTag" hidden>다른 사람의 선택이 실시간으로 반영됩니다</p>
    <button class="s-btn red" id="bBook" type="button" hidden>이 상영관 예매하기</button>
  </section>
  <section id="panel" aria-live="polite">
    <div id="pEmpty">
      <h3>좌석 고르기</h3>
      <p class="hint">좌석을 누르면 그 자리에서 보는 스크린으로 이동합니다.</p>
      <dl class="facts" id="facts"></dl>
    </div>
    <div id="pSeat" hidden>
      <h3>보고 있는 좌석</h3>
      <div class="seatname"><span id="sName"></span><span class="state" id="sState"></span></div>
      <p class="hint" id="sInfo"></p>
      <div class="row">
        <button class="s-btn" id="bLeft" type="button" aria-label="왼쪽 좌석 시야 보기">왼쪽 자리</button>
        <button class="s-btn" id="bRight" type="button" aria-label="오른쪽 좌석 시야 보기">오른쪽 자리</button>
      </div>
      <div class="row" id="rowView" style="display:none">
        <button class="s-btn" id="bView" type="button">이 자리 시야 보기</button>
      </div>
      <div class="row">
        <button class="s-btn dark" id="bPick" type="button">이 좌석 선택</button>
      </div>
    </div>
  </section>
  <section id="bar">
    <dl class="sum">
      <div><dt>선택 좌석</dt><dd id="selList">없음</dd></div>
      <div><dt>합계</dt><dd id="selTotal">0원</dd></div>
      <div id="timerWrap" hidden><dt>남은 시간</dt><dd id="timer">5:00</dd></div>
    </dl>
    <button class="s-btn red" id="bPay" type="button" disabled>결제하기</button>
  </section>
  <details id="dims"><summary>좌석 시야는 추정 치수로 그린 것입니다</summary><ul id="dimList"></ul></details>
</aside>`;
