// A standard contact link remains usable without JavaScript or native dialogs.
(() => {
  if (!window.HTMLDialogElement?.prototype.showModal) return;
  const clubs = {
    rye: { name: "Rye", number: "(603) 945-1139" },
    middleton: { name: "Middleton", number: "(978) 307-3820" },
  };
  const dialog = document.createElement("dialog");
  dialog.className = "nepc-lesson";
  dialog.setAttribute("aria-labelledby", "lesson-title");
  dialog.setAttribute("aria-describedby", "lesson-intro");
  dialog.innerHTML = '<button type="button" aria-label="Close" autofocus><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>' +
    '<h2 id="lesson-title"></h2><p id="lesson-intro">Tell the front desk how many players are coming, what you want to practice and when you’re free.</p>' +
    '<div class="nepc-lesson-clubs"></div>';
  document.body.append(dialog);
  const options = dialog.querySelector(".nepc-lesson-clubs");
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });

  function clubContact(id, coach) {
    const { name, number } = clubs[id];
    const phone = "+1" + number.replace(/\D/g, "");
    const email = id + "@nepclub.com";
    const subject = "Lesson request" + (coach ? " with " + coach : "") + " in " + name;
    const body = "Hi NEPC " + name + ",\r\n\r\nI’d like to request a lesson" +
      (coach ? " with " + coach : "") + ".\r\n\r\nPlayers: \r\nPractice goals: \r\nAvailability: \r\nName and phone: ";
    const row = document.createElement("section");
    row.innerHTML = '<h3></h3><a class="nepc-lesson-email"></a><div><a>Call</a><a>Text</a></div>';
    row.querySelector("h3").textContent = "NEPC " + name;
    const [mail, call, text] = row.querySelectorAll("a");
    mail.href = "mailto:" + email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    mail.textContent = email;
    call.href = "tel:" + phone;
    call.textContent = "Call " + number;
    text.href = "sms:" + phone;
    text.setAttribute("aria-label", "Text NEPC " + name + " at " + number);
    return row;
  }

  document.querySelectorAll("[data-lesson-request]").forEach(link => {
    const card = link.closest("[data-coach-clubs]");
    const coach = card?.querySelector("h3").textContent.trim();
    link.setAttribute("aria-haspopup", "dialog");
    if (coach) link.setAttribute("aria-label", "Request lesson with " + coach);
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const selected = link.dataset.lessonRequest ||
        document.querySelector('[data-coach-filter][aria-pressed="true"]')?.dataset.coachFilter;
      const locations = card ? card.dataset.coachClubs.split(" ") : Object.keys(clubs);
      const available = locations.includes(selected) ? [selected] : locations;
      dialog.querySelector("h2").textContent = "Request a lesson" + (coach ? " with " + coach : "");
      options.replaceChildren(...available.map(id => clubContact(id, coach)));
      dialog.showModal();
      event.preventDefault();
    });
  });
})();
